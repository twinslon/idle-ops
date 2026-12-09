// The fake-agent console: renders user prompts and streams response blocks.
// All user-derived text is inserted via textContent (XSS-safe); highlight()
// operates on pre-escaped text only.

import { highlight } from '../content/highlight.js';

const MAX_NODES = 300;

export class ConsoleView {
  constructor(el) {
    this.el = el;
    this.queue = [];
    this.busy = false;
    this.skip = false;
    this.following = true; // user is at the bottom → keep pinning
    this.el.addEventListener('click', () => { this.skip = true; }); // click = fast-forward
    // The user's scroll position is the only authority on "following".
    // Our own pin-to-bottom lands at gap 0 and keeps following = true.
    this.el.addEventListener('scroll', () => {
      this.following = this.el.scrollHeight - this.el.scrollTop - this.el.clientHeight < 80;
    });
  }

  push(text, blocks) {
    this.#userLine(text);
    this.following = true; // a fresh prompt always jumps to the reply
    this.#scroll(true);
    this.queue.push(blocks);
    this.#drain();
  }

  // agent-initiated output (boot banner, events) — no user line
  system(blocks) {
    this.queue.push(blocks);
    this.#drain();
  }

  #drain = async () => {
    if (this.busy) return;
    this.busy = true;
    // follower: while a response plays, keep pinning to the bottom (unless the
    // user scrolled up to read — the scroll listener clears `following`)
    const follower = setInterval(() => this.#scroll(), 150);
    try {
      while (this.queue.length) {
        this.skip = false;
        await this.#play(this.queue.shift());
        this.#scroll(); // catch the tail of a finished response
      }
    } finally {
      clearInterval(follower);
    }
    this.busy = false;
  };

  #wait(ms) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (t) => (this.skip || t - t0 >= ms ? resolve() : requestAnimationFrame(step));
      requestAnimationFrame(step);
    });
  }

  // stream text into a textContent node, char-groups per frame
  #stream(node, text, perFrame = 4) {
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        if (this.skip) { node.textContent += text.slice(i); return resolve(); }
        i += perFrame;
        node.textContent += text.slice(i - perFrame, i);
        this.#scroll();
        i >= text.length ? resolve() : requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // Pin to bottom when following (or forced). Flag is maintained by the
  // scroll listener; measurement here would race against streaming appends.
  #scroll(force = false) {
    if (force || this.following) this.el.scrollTop = this.el.scrollHeight;
  }

  #add(tag, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    this.el.appendChild(el);
    while (this.el.children.length > MAX_NODES) this.el.firstChild.remove();
    this.#scroll();
    return el;
  }

  #userLine(text) {
    const el = this.#add('div', 'u');
    const p = document.createElement('span');
    p.className = 'ps1';
    p.textContent = '❯ ';
    el.appendChild(p);
    el.appendChild(document.createTextNode(text));
  }

  async #play(blocks) {
    for (const b of blocks) {
      if (b.type === 'thinking') {
        const el = this.#add('div', 'thinking');
        await this.#stream(el, '◔ ' + b.text, 6);
        await this.#wait(120);
      } else if (b.type === 'plan') {
        const el = this.#add('ul', 'plan');
        const items = b.items.map((t) => {
          const li = document.createElement('li');
          li.textContent = '◻ ' + t;
          el.appendChild(li);
          return li;
        });
        for (const li of items) {
          await this.#wait(this.skip ? 0 : 90);
          li.textContent = li.textContent.replace('◻', '✓');
          li.classList.add('done');
          this.#scroll();
        }
      } else if (b.type === 'tool') {
        const wrap = this.#add('div', 'tool');
        const head = document.createElement('div');
        head.className = 'cmd' + (b.ok ? '' : ' fail');
        head.textContent = '$ ' + b.cmd;
        wrap.appendChild(head);
        const out = document.createElement('pre');
        out.className = b.ok ? 'out' : 'out fail';
        wrap.appendChild(out);
        for (const line of b.lines) {
          await this.#wait(this.skip ? 0 : 24);
          out.textContent += line + '\n';
          this.#scroll();
        }
        if (!b.ok) await this.#wait(200);
      } else if (b.type === 'file') {
        const wrap = this.#add('div', 'file');
        const head = document.createElement('div');
        head.className = 'fname';
        head.textContent = '📝 ' + b.name;
        wrap.appendChild(head);
        const pre = document.createElement('pre');
        wrap.appendChild(pre);
        const lines = b.body.split('\n');
        let i = 0;
        while (i < lines.length) {
          if (this.skip) { pre.textContent = b.body; break; }
          pre.textContent += lines.slice(i, i + 3).join('\n') + '\n';
          i += 3;
          this.#scroll();
          await this.#wait(28);
        }
        pre.innerHTML = highlight(b.body, b.lang); // pre-escaped inside
        await this.#wait(60);
      } else if (b.type === 'result') {
        const el = this.#add('div', 'result');
        el.textContent = b.text;
        el.classList.add('pop-in');
        await this.#wait(this.skip ? 0 : 250);
      }
    }
  }
}

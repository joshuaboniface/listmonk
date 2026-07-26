// Campaign content-type conversion helpers (richtext/html/markdown/plain/visual).
// Lazy-loaded by campaign.js only when a content-type switch happens.
import { html as beautify } from 'js-beautify';
import TurndownService from 'turndown';
import htmlToPlainText from 'textversionjs';
import { api } from './main.js';
import markdownToVisualBlock from './editor.js';

const turndown = new TurndownService();

function trimLines(str, removeEmptyLines) {
  const out = str.split('\n');
  for (let i = 0; i < out.length; i += 1) {
    const line = out[i].trim();
    if (removeEmptyLines) {
      out[i] = line;
    } else if (line === '') {
      out[i] = '';
    }
  }
  return out.join('\n').replace(/\n\s*\n\s*\n/g, '\n\n');
}

export function beautifyHTML(str) {
  // Pad all tags with linebreaks.
  let s = trimLines(str.replace(/(<(?!(\/)?a|span)([^>]+)>)/ig, '\n$1\n'), true);
  // Remove extra linebreaks.
  s = s.replace(/\n+/g, '\n');

  return beautify(s, {
    indent_size: 4,
    indent_char: ' ',
    max_preserve_newlines: 2,
    inline: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'strong', 'span', 'em', 'i', 'code', 'a'],
  }).trim();
}

// htmlToPlainText converts HTML to a plaintext alt body.
export { htmlToPlainText };

// convert converts a campaign body from one content type to another. It returns
// { body, bodySource }. Markdown => richtext/html requires a backend call.
export async function convert(body, from, to) {
  let out = body ?? '';
  let bodySource = null;

  let isHTML = false;
  if (from === 'richtext' || from === 'html' || from === 'visual') {
    const d = document.createElement('div');
    d.innerHTML = out;
    out = beautifyHTML(d.innerHTML.trim());
    isHTML = true;
  }

  if (isHTML) {
    switch (to) {
      case 'plain': {
        const d = document.createElement('div');
        d.innerHTML = out;
        out = trimLines(d.innerText.trim(), true);
        break;
      }
      case 'markdown':
        out = turndown.turndown(out).replace(/\n\n+/ig, '\n\n');
        break;
      case 'visual': {
        const md = turndown.turndown(out).replace(/\n\n+/ig, '\n\n');
        bodySource = JSON.stringify(markdownToVisualBlock(md));
        break;
      }
      default:
        // Switching between HTML formats; body is already beautified.
        break;
    }
  } else if (from === 'markdown' && (to === 'richtext' || to === 'html')) {
    // Markdown => HTML requires a backend conversion.
    const data = await api('campaigns.content', '/campaigns/1/content', 'POST', {
      id: 1, body: out, from, to,
    });
    out = beautifyHTML(String(data).trim());
  } else if (from === 'plain' && (to === 'richtext' || to === 'html')) {
    out = out.replace(/\n/ig, '<br>\n');
  } else if (to === 'visual') {
    bodySource = JSON.stringify(markdownToVisualBlock(out));
  }

  return { body: out, bodySource };
}

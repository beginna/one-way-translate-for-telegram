// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { webAAdapter } from '@/content/adapters/web-a';
import { webKAdapter } from '@/content/adapters/web-k';

function page(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

describe('names and descriptions', () => {
  it('Web K: finds the chat name, the profile name and the description', () => {
    const root = page(`
      <div class="chat-info"><span class="peer-title">Name</span></div>
      <div class="chatlist-chat"><span class="peer-title">Chat in list</span></div>
      <div class="profile-container">
        <div class="sidebar-header__title"><span class="i18n">Channel Info</span></div>
        <div class="sidebar-header__title"><span class="peer-title">Name</span></div>
        <div class="profile-name"><span class="peer-title">Name</span></div>
        <div class="row"><div class="row-title pre-wrap">Description</div><div class="row-title">t.me/link</div></div>
      </div>
      <div class="chatlist"><span class="peer-title">Other chat</span></div>`);
    const found = webKAdapter.findLabelTexts!(root).map((e) => e.className + ':' + e.textContent);
    expect(found).toEqual(['peer-title:Name', 'peer-title:Name', 'row-title pre-wrap:Description']);
    expect(webKAdapter.findTooltipTexts!(root).map((e) => e.textContent)).toEqual(['Name', 'Chat in list']);
  });

  it('Web A: finds the chat name in the header only', () => {
    const root = page(`
      <div class="MiddleHeader"><div class="ChatInfo"><div class="title"><h3 class="fullName">Name</h3></div></div></div>
      <div class="ChatList"><h3 class="fullName">Other chat</h3></div>`);
    expect(webAAdapter.findTooltipTexts!(root).map((e) => e.textContent)).toEqual(['Name']);
  });
});

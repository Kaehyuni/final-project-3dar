// The workspace stylesheet makes the resources panel a flex container. Honor
// its hidden attribute even if the separate chat stylesheet has not arrived.
// Once mounted, the existing workspace code owns the panel and its focus.
const startupStyle = `  <style id="bridge-startup-style">
    #workspace-materials[hidden], #workspace-resizer[hidden],
    #workspace-materials [hidden] { display: none !important; }
    :where(.assistant-workspace) { margin: 0; color: #17273d; font: 1rem/1.5 system-ui, sans-serif; }
    :where(.workspace-bar, .workspace-header-tools) {
      display: flex; align-items: center; gap: .5rem;
    }
    :where(.workspace-bar) { flex-wrap: wrap; justify-content: space-between; padding: .5rem .8rem; }
    :where(.workspace-bar h1) { margin: 0; font-size: 1.1rem; }
    :where(.workspace-home, .workspace-header-tools a) { color: #003385; }
    :where(.workspace-bar button, #workspace-close) { min-height: 44px; }
    :where(.workspace-chat, #workspace-assistant) { min-width: 0; }
    :where(#workspace-assistant textarea) { max-width: 100%; box-sizing: border-box; }
    #bridge-startup {
      box-sizing: border-box; max-width: 32rem; margin-inline: auto;
      padding: clamp(1rem, 6vh, 4rem) 1rem; color: #243b5c; text-align: center;
      font: 1rem/1.5 system-ui, sans-serif; overflow-wrap: anywhere;
    }
    #bridge-startup p { margin: 0 0 .75rem; }
    #bridge-startup nav { display: flex; justify-content: center; flex-wrap: wrap; gap: .65rem; }
    #bridge-startup a {
      display: inline-flex; align-items: center; min-height: 44px; padding-inline: .8rem;
      color: #003385; background: #edf4ff; border-radius: .6rem; font-weight: 600;
    }
    #bridge-startup a:focus-visible { outline: 3px solid #003385; outline-offset: 3px; }
    .assistant-workspace:has(#bridge-startup) :is(#workspace-chat-options, #workspace-toggle) {
      display: none !important;
    }
    @media (max-width: 600px) {
      /* The practice link moves out of the header when the reader mounts. */
      .assistant-workspace .workspace-bar:has(.workspace-header-tools > #bridge-chemistry-practice) {
        display: flex; flex-wrap: wrap; justify-content: space-between; gap: .4rem;
        padding: .4rem .75rem;
      }
      .workspace-header-tools:has(> #bridge-chemistry-practice) {
        max-width: 100%; flex-wrap: wrap; justify-content: center;
      }
      .workspace-header-tools > #bridge-chemistry-practice {
        display: inline-flex; align-items: center; min-height: 44px; font-size: .85rem;
      }
      /* Keep actual button text visible if the mobile icons never mount. */
      .assistant-workspace .workspace-home:not(:has(.bridge-mobile-icon)),
      .assistant-workspace #workspace-chat-options:not(:has(.bridge-mobile-icon)),
      #workspace-assistant .chat-actions button[type=submit]:not(:has(.bridge-mobile-icon)) {
        font-size: .8rem; width: auto; min-width: 44px; padding-inline: .45rem;
      }
      #workspace-assistant .chat-actions:not(:has(button[type=submit] .bridge-mobile-icon)) {
        flex-wrap: wrap;
      }
    }
    @media (max-width: 365px) {
      .assistant-workspace .workspace-bar:has(#bridge-chemistry-practice) {
        padding-inline: .5rem; gap: .2rem;
      }
      .workspace-bar:has(#bridge-chemistry-practice) .workspace-home { padding-inline: 0; }
      .workspace-header-tools > #bridge-chemistry-practice { font-size: .73rem; }
    }
  </style>`;

// mountAssistant replaces the contents of this exact host. The fallback
// requires no timer, network request, JavaScript listener or dismissal.
const startupHost = `      <div id="workspace-assistant">
        <div id="bridge-startup">
          <p role="status">If chat doesn’t open, try reloading the page.</p>
          <noscript><p>Turn on JavaScript to use BridgeAssist.</p></noscript>
          <nav aria-label="Chat help">
            <a href="">Reload chat</a>
            <a href="/resources.html">Study resources</a>
          </nav>
        </div>
      </div>`;

export function prepareStartup(html){
  if(!html.includes('class="assistant-workspace"')||html.includes('id="bridge-startup-style"'))return html;
  const styles=/^ *<link rel="stylesheet"/m;
  const host=/^ *<div id="workspace-assistant"><\/div>\s*<noscript>.*?<\/noscript>/m;
  if(!styles.test(html)||!host.test(html))throw Error('Review the updated BridgeAssist startup markup before publishing.');
  return html.replace(styles,match=>startupStyle+'\n'+match).replace(host,startupHost);
}

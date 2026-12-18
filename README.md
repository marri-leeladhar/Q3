# Q3 - Closed Shadow DOM pathfinding + accessibility-tree prompt

## Setup (Windows PowerShell or Mac)
```
node -v                      # v20+
cd q3-shadow-dom
npm install
npx playwright install chromium
npm test
```

## Files
```
q3-shadow-dom/
|-- test-page.html                          fixture: closed shadow -> open shadow -> iframe -> button (ids change every load)
|-- src/shadowFinder.js                     attachShadow patch (init script) + raw JS finder string builder
|-- tests/shadow-dom.spec.js                negative control, 5-refresh proof, in-page click
`-- prompts/a11y-locator-system-prompt.md   Part 2: Chain-of-Thought system prompt
```
Open test-page.html directly in a browser to inspect the structure by hand
(`document.querySelector('main-application').shadowRoot` prints null).

# Page Snapshots

Directory for storing HTML/DOM snapshots of pages so AI can accurately map element → selector when generating automation code.

## How to Use

1. **Export HTML from DevTools:**
   - Open the page to test in browser
   - F12 → Elements → Right-click on main form/container
   - Copy → Copy outerHTML

2. **Save file:** `docs/page-snapshots/<page-name>.html`

3. **When sending prompt to AI:** Specify file path or paste content into chat

## File Naming

- `login.html` - Login page
- `quick-resume.html` - Quick resume page
- `profile.html` - Profile page
- ...

## Notes

- Only save necessary HTML (form, main section), avoid large files
- Update snapshot when UI changes
- Optional: Not required if QC describes elements clearly in scenario

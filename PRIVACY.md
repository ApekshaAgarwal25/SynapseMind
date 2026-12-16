# Privacy Policy for SynapseMind Chrome Extension

**Data collection and storage:** SynapseMind saves your history (past summaries and mind maps) **locally in your browser** using Chrome's storage API. This history is not sent to any server.

**Data usage:** When you ask for a summary or mind map, the text you selected is sent to the SynapseMind backend, which forwards it to Google's Gemini API to generate the result. The backend does not store your text beyond handling the request.

**Third parties:** Selected text is processed by Google's Gemini API as described above. SynapseMind does not sell or share your data with anyone else. The popup also loads the Inter font from Google Fonts.

**Permissions explained:**
- `activeTab` and `scripting` - read the text you selected on the current page
- Access to all websites (`<all_urls>`) - lets the content script capture your text selection on any page you choose to use SynapseMind on
- `contextMenus` - adds the right-click "Generate with SynapseMind" option
- `storage` - saves your selected text and your local history

**Contact:** [apeksha25007@gmail.com]

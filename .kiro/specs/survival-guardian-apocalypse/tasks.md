# Tasks: Apocalypse Mode (F07)

- [x] 1. Server: Apocalypse prompt and fiction label in `agent.js`, fiction note in `precheck.js`, Apocalypse fallback entries. Tested: 28 Node checks (section 10 demo scenario with the fallback and with a mock AI endpoint: fiction label, High urgency, threats, four plan sections, inventory notes, sources, update adds "Exit blocked" and "Other people" changes, fiction plan overrides, pre-check fiction note in Apocalypse only, no double label, Apocalypse prompt and inventory only in the Apocalypse AI prompt).
- [x] 2. UI: banner, Exit button, theme, separate session per mode. Tested in headless Edge: 39 checks (banner and Outbreak theme, fiction empty state, demo flow steps 2-8 with inventory and knowledge base, pre-check in Apocalypse, General chat shows no fiction after a switch, General request sends no inventory, Apocalypse request sends it, Exit button, no overflow at 375px, no JS errors).

Note on F07.6: the app keeps one session per mode instead of clearing on a switch. The chats never mix, and switching back restores the other chat.

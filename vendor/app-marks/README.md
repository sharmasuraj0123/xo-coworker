# App marks

Settings › Connectors displays these marks on the tiles under Apps you use and on the Vercel, Google Drive and OneDrive rows under Services, through the `apm` classes in
`modules/settings/configuration.css`. An app without a mark here shows its first letter in a tile.

Gmail, Slack, Google Calendar, Notion, Google Meet, Figma, Telegram, Google Drive, OneDrive and Vercel come from the "logos" set by gilbarbara
(CC0-1.0), via `@iconify-json/logos` 1.2.21. The marks belong to their respective owners.
Google Docs, Sheets and Slides were drawn for XO in the shape of the Google file icons, because that set has none.

| Local file | Display |
| --- | --- |
| `gmail.svg` | Original colors |
| `googlecalendar.svg` | Original colors |
| `googledocs.svg` | Original colors |
| `googlesheets.svg` | Original colors |
| `googleslides.svg` | Original colors |
| `googlemeet.svg` | Original colors |
| `notion.svg` | Original colors |
| `slack.svg` | Original colors |
| `figma.svg` | Original colors |
| `telegram.svg` | Original colors |
| `gdrive.svg` | Original colors |
| `onedrive.svg` | Original colors |
| `vercel.svg` | One colour: a mask filled with the text colour |

Each file is named for the toolkit or connector id the server lists. The standalone SVGs keep their own view boxes and have no
inline styles, titles or outside references. The element displaying each mark supplies its accessible name.

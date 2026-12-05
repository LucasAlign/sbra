# Gary's library

Ask Gary answers in Gary Seibert's voice using the articles in this folder.

## Adding articles

Put each article in its own `.md` or `.txt` file here (subfolders are fine). An
optional header at the top sets the title, date and link Gary cites:

```
---
title: How to Engage Your Employees
date: 2019-04-15
url: https://www.sbrassociation.com/...
---
The article text goes here, as plain paragraphs separated by blank lines.
```

Without a header, the first `# Heading` or the file name becomes the title.

The app indexes this folder automatically and picks up new files within a
minute; no rebuild is needed when running with `npm start`/`npm run dev`.
Gary's Small Business Resource Show episodes and the SBRA article catalog are
always searchable too, even before any articles are added.

This README is not indexed.

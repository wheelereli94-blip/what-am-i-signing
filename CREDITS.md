# Credits

## ContractGuard

- Project: ContractGuard by Yufeng He
- URL: https://github.com/he-yufeng/ContractGuard
- License: MIT (checked in the project's LICENSE file, Copyright (c) 2026 Yufeng He)
- What was borrowed (ideas and short adapted wording, no code; ContractGuard is written in Python):
  - The overall letter **fairness grade** shown at the top of results.
  - A suggested **replacement wording for each red flag** ("redline" / "suggested rewrite" in
    ContractGuard), here called "Ask for this instead" and labelled as a suggestion, not legal advice.
  - A **compare two versions** mode. ContractGuard compares two full analyses by issue title; this app
    instead diffs the text in the browser and sends only the changed parts to the AI.
  - A **fixed statute checklist** that runs beside the AI review for one jurisdiction (ContractGuard has
    one for California residential leases); this app's is a Maine lease checklist written from the Maine
    statutes themselves.
  - Prompt rule 10 ("Be honest: if the document is fair, say so. Do not make up problems to fill the lists.")
    is adapted from ContractGuard's system prompt ("HONEST: If the contract is fair, say so. Don't
    manufacture issues.").

ContractGuard's license, as published:

```
MIT License

Copyright (c) 2026 Yufeng He

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Maine statutes

The Maine lease checklist (`js/maine.js`) is written in plain words from the Maine Revised Statutes,
Title 14, as published by the Maine Legislature at https://legislature.maine.gov/statutes/14/ (read December 2026).

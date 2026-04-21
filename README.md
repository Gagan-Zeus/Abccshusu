# To-Do List Website

## Overview

A lightweight to-do list web app built with plain HTML, CSS, and JavaScript.  
It supports creating, completing, and removing tasks, with data persisted in `localStorage`.

## Setup

No package installation is required.

```bash
git clone https://github.com/Gagan-Zeus/forge.git
cd forge
```

## Run

Serve the project directory with a static file server, then open the shown local URL in your browser.

```bash
python3 -m http.server 8000
```

## Testing

Run these non-interactive checks (CI-friendly) to validate required files and JavaScript syntax:

```bash
set -euo pipefail
test -f index.html
test -f css/styles.css
test -f js/app.js
test -f js/todoStore.js
test -f js/todoUI.js
node --check js/app.js
node --check js/todoStore.js
node --check js/todoUI.js
grep -q 'css/styles.css' index.html
grep -q 'js/app.js' index.html
```
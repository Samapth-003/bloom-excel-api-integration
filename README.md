# Bloom Excel and API

Function 22. Opens Excel, CSV and JSON, lets you choose, rename and order columns, and saves a clean Excel, CSV or JSON file. Works for any table, not only Bloom data.

## Start

Open the page with Node 22.13 or newer. There is nothing to install.

```sh
node server.js
```

It prints an address such as `http://127.0.0.1:8322/`. The page also works from any static host, such as GitHub Pages, and can be added to a phone's home screen. It opens with sample data about made-up companies.

Files are read and written on your device. Nothing is uploaded.

## What the Excel file gets right

- Real dates, in India time, and real numbers. Codes such as `007` stay text.
- ₹ amounts with lakh and crore commas on any computer, whatever its region setting.
- Text that looks like a formula stays text, in Excel and in CSV.
- A last sheet that says where the data came from, and whether it is sample data.
- Broker files with titles above the table: the header row is found, and can be changed.

Limits: 1,00,000 rows and 500 columns. Password-protected and old `.xls` files must first be saved as `.xlsx`. Lakh and crore commas suit the saved value. If you type a number of a very different size into a cell, format it again.

## Command line

```sh
node cli.js holdings.xlsx holdings.csv
node cli.js https://your-server/v2/view prices.xlsx
node cli.js link prices.json
```

`link` gives Excel a live address on your own computer. In Excel choose **Data**, **From Web**, and paste it. **Refresh All** reads the file or address again. Only programs on the same computer can use the link. Set `BLOOM_KEY` if the source needs a key.

## Use it in code

```js
import { run } from "./src/index.js";
import { open, save } from "./src/convert.js";
import { fetchAll } from "./src/api.js";

const { records } = await fetchAll("https://your-server/v2/view", { key });
const { body } = await save("xlsx", [{ name: "Prices", records }], { source: "My server" });
```

`fetchAll` reads every page and fails if the data changes midway, so an export is never partial.

## Inside Bloom

`bloom.json` describes this function to the Bloom dashboard. The files in `shared/` are unmodified copies from [bloom-infrastructure](https://github.com/Samapth-003/bloom-infrastructure), so this repository runs alone. This tool describes data. It gives no advice to buy or sell.

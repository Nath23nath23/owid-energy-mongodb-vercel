# Global Energy Analytics Dashboard (OWID + MongoDB + Vercel)

This starter project uses the **Energy dataset from Our World in Data**.

## Dataset selected

- Dataset: Our World in Data – Energy dataset
- Catalog: https://catalog.ourworldindata.org/energy/owid_energy/
- Direct CSV: https://catalog.ourworldindata.org/energy/owid_energy/owid_energy.csv
- Catalog release used when this project was prepared: 2026-09-10
- Catalog size: 19,494 rows × 130 columns (about 8.7 MB)
- Observation years shown in the catalog: 1700–2025

### Assignment-ready dataset description (about 150 words)

The selected dataset is the Energy dataset published by Our World in Data (OWID), available through the OWID Data Catalog. The catalog lists 19,494 records and 130 columns, covering country- and region-level observations from 1700 to 2025. Its fields include the country name, year, ISO code, population, gross domestic product, total energy supply, energy supply per person, energy sources such as coal, oil, gas, nuclear and renewables, and electricity generation indicators. The dataset combines information from the Energy Institute's Statistical Review of World Energy, Ember, the U.S. Energy Information Administration, and other historical sources, with processing by Our World in Data. It was selected because it exceeds the assignment's minimum of 10,000 rows and contains multiple numerical indicators suitable for data cleaning, MongoDB aggregation, and visualization. The dashboard can compare energy supply over time, rank countries by energy use, and show the composition of energy sources. Users can filter results by country or region and observation year.

## Technology stack

- Dataset: Our World in Data Energy dataset (CSV)
- Database: MongoDB Atlas
- Frontend: React + Vite
- Visualizations: Chart.js
- Import and cleaning: Node.js + csv-parser
- Deployment: Vercel

## 1. Create MongoDB Atlas database

1. Create an account at https://www.mongodb.com/cloud/atlas.
2. Create a free cluster and a database user.
3. Configure Network Access to allow your development computer to connect. For a classroom demo, you may temporarily allow `0.0.0.0/0`; use a strong password and tighten access where practical.
4. Select **Connect → Drivers → Node.js** and copy the connection string.
5. Copy `.env.example` to `.env` and enter your MongoDB URI.

Default database and collection:
- Database: `owid_energy_analytics`
- Collection: `energy_records`

## 2. Download the raw OWID dataset

```bash
npm install
npm run download:data
```

This downloads the original CSV to `data/raw/owid_energy.csv`. The raw CSV is deliberately excluded from Git by `.gitignore` to avoid committing a data file unnecessarily. Upload this raw CSV separately to Google Drive, Supabase Storage, Cloudflare R2, or another storage option accepted by your instructor. Take the required screenshot of the uploaded file.

## 3. Import and clean the data

Create `.env` in the project root:

```env
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@YOUR_CLUSTER.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=owid_energy_analytics
MONGODB_COLLECTION=energy_records
```

Then run:

```bash
npm run import:data
```

The import script:
- keeps the dataset's country, year, ISO code and all other indicator columns;
- converts numeric CSV values to numbers and blank values to `null`;
- skips records without a country or valid year;
- applies an IQR filter to `total_energy_annual_change_pct` and removes records outside the statistical fences (rows with no value for that indicator are retained);
- applies min-max normalization to `total_energy_per_capita_kwh` and stores the result as `total_energy_per_capita_normalized`;
- creates MongoDB indexes for country/year lookups and energy ranking queries;
- replaces the previous collection content when rerun, avoiding duplicate imports.

Check the final document count in MongoDB Atlas → **Browse Collections**. The count should remain above 10,000. The source catalog reports 19,494 rows before cleaning; the importer prints the actual number retained after cleaning.

## 4. Run locally

```bash
npm run dev
```

Open the local Vite URL shown in the terminal, commonly http://localhost:5173. Vite serves the UI; the `/api/dashboard` serverless route is intended for Vercel deployment. To test the Vercel function locally, install/use the Vercel CLI and run `npx vercel dev`.

## 5. Deploy to Vercel

1. Push the project source to a GitHub repository. Do not commit `.env` or the raw CSV.
2. Import the repository at https://vercel.com.
3. Set the build command to `npm run build` and output directory to `dist`.
4. In Project Settings → Environment Variables, add:
   - `MONGODB_URI`
   - `MONGODB_DB` with value `owid_energy_analytics`
   - `MONGODB_COLLECTION` with value `energy_records`
5. Redeploy after adding the environment variables.
6. Open the deployed website and confirm the charts load from MongoDB.

Keep the MongoDB URI in Vercel environment variables. Never place database credentials in React frontend code or commit them to GitHub.

## 6. Three analytical queries

The API runs MongoDB queries for these business questions:

1. **How has total energy supply changed over time in a selected country or region?** The API retrieves yearly total energy supply and electricity generation values for the selected location; the dashboard plots them in a line chart.
2. **Which countries have the highest total energy supply in the latest year available?** The API filters to country ISO codes, sorts by `total_energy_twh`, and returns the top 10 records for the latest year.
3. **What is the selected location's energy-source mix in the selected year?** The dashboard uses the latest or selected year record and displays coal, oil, gas, nuclear and renewable energy supply in a doughnut chart.

## 7. Dashboard requirements covered

- Three chart types: line, horizontal bar and doughnut.
- Interactive filters: country/region dropdown and observation-year dropdown.
- KPI cards: total energy supply, energy supply per person, renewables share and electricity generation.
- Responsive layout for desktop and mobile.

## 8. Suggested submission screenshots

1. OWID Energy Catalog page showing dataset title and row/column count.
2. Raw `owid_energy.csv` file uploaded to cloud storage.
3. MongoDB Atlas `energy_records` collection and document count.
4. `database/schema.json` and the importer code.
5. Dashboard showing KPI cards, three chart types and working filters.
6. Vercel deployment page and the live deployed URL.

## Data attribution

Credit Our World in Data and check the underlying source licenses before redistributing the dataset. The catalog identifies the Energy Institute's Statistical Review of World Energy, Ember, the U.S. Energy Information Administration and additional historical sources. Catalog page: https://catalog.ourworldindata.org/energy/owid_energy/

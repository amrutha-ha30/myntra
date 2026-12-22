# 3-Minute Demo Script — FitTogether

## Prerequisites

1. Database migrated and seeded (`npx prisma migrate deploy && npm run db:seed`).
2. App running at `http://localhost:3000`.
3. Two browser windows (or one normal + one incognito window for sharing verification).

## Step-by-Step Walkthrough

### 1. Storefront & Office Demo Entry (~20s)
- Open `/` and click **Launch Office Demo in Builder**.
- Notice the URL pre-loads `occasion=OFFICE`, `budget=2500`, and locks `Kora Thread Crisp White Poplin Office Shirt` (₹799).

### 2. Lock & Remix Within Budget (~35s)
- Click **Complete My Look** (or **Lock & Remix**).
- Show the combined total staying under ₹2,500, remaining budget badge, and rule-derived explanations.
- Click **Lock & Remix** again to cycle to a distinct valid alternative while the locked shirt stays unchanged.
- Optional: lower budget to `1000` and click **Lock & Remix** to demonstrate the honest `CONFLICT` / `NO_MATCH` diagnostic with concrete suggestions. Restore budget to `2500`.

### 3. Size & Fit Advisor (~35s)
- Click **Check fit** on the shirt.
- Enter height `175`, weight `70`, preferred fit `Regular`, and chest `96` → click **Calculate Fit Estimate**.
- Point out the measurement-based recommendation, confidence score cap disclosure (`Prototype confidence score; not a measured probability of fit`), and click **Use Size**.
- Show the Sky Pinstripe Shirt (`/products/kora-sky-pin-stripe-shirt`) where recommended size `M` is out of stock (recommendation is preserved honestly).

### 4. Save & Public Share (~35s)
- Click **Save Look** (sign in as `customer@fittogether.demo` if not already signed in; draft is preserved).
- Name it `Office Demo Look` and save to `/lookbook`.
- Click **Share** → copy link → open in an incognito/guest browser window.
- Show that no owner email, fit profile, or private sizes appear, and click **Customize this look** to create a personal draft without editing the owner's look.

### 5. Cart, Mock Checkout & Fit Feedback (~40s)
- Back in the signed-in customer window, select sizes for all 3 pieces in `/builder` and click **Add Look to Cart**.
- Open `/cart` → **Proceed to Mock Checkout** → **Place Mock Order**.
- Click **View Order & Submit Fit Feedback**.
- Submit `TOO_TIGHT` + `Would return: Yes` + reason `SIZE` on the shirt.

### 6. Admin Store Insights (~20s)
- Sign in as `admin@fittogether.demo` and open **Store Insights** (`/insights`).
- Toggle **Include demo data** off to isolate the brand-new live feedback record, then turn it back on to show combined historical + live counts.

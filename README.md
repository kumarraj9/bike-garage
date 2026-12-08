# MotoMitra Pre-Launch Validation Website

A mobile-friendly pre-launch interest registration website for **MotoMitra** featuring an optional preferred pickup date & time request calendar.

> **Important:** This is a pre-launch validation website. The calendar collects customer pickup preferences only and does not display live operational availability, reserve slots, or confirm bookings.

## Features

- **Preferred Pickup Calendar (`js/calendar.js`)**
  - Custom mobile-friendly month calendar styled in MotoMitra's navy & muted green palette.
  - Enforces a minimum lead time of **2 days ahead** from the customer's local date.
  - Optional for customers who are just exploring (includes a **Clear preference** action).
- **Pickup Preferences & Form Behaviour (`js/form.js`)**
  - Time slots: `Morning: 9 AM – 12 PM`, `Afternoon: 12 PM – 3 PM`, `Evening: 3 PM – 6 PM`.
  - Pickup location: `Home` or `Office`, plus **Pickup Locality** and **Pickup Address** fields.
  - Date flexibility: `Flexible date` or `Specific date`.
  - Selecting `Specific date` requires both a preferred date and a preferred pickup time slot.
  - Displays the required notice after selection:
    > *"Your preferred pickup date and time will be recorded as a request. Our team will confirm availability after launch."*
- **Google Sheets Integration (`google-apps-script/Code.gs`)**
  - Automatically ensures and writes these columns alongside customer registration details:
    - `Preferred Pickup Date`
    - `Preferred Pickup Time`
    - `Pickup Location`
    - `Pickup Address`
    - `Date Flexibility`
- **Analytics (`js/analytics.js`)**
  - Fires `pickup_preference_selected` on calendar/preference interaction (Meta Pixel `trackCustom`, GA4 `gtag`, and GTM `dataLayer`).
  - Fires `Lead` **only** after full registration validation and submission succeed.

## Local Preview

Because the frontend uses native ES modules, serve the folder over HTTP:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Google Sheets Setup

1. Open your Google Sheet and go to **Extensions → Apps Script**.
2. Paste the contents of `google-apps-script/Code.gs` into the script editor.
3. Click **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Copy the generated Web App URL and paste it into `GOOGLE_APPS_SCRIPT_URL` in `js/config.js`.

Until `GOOGLE_APPS_SCRIPT_URL` is configured, submissions run in local browser preview mode (`localStorage` key `motomitra_preview_registrations`).

## Running Tests

```bash
npm test
```

# 🚖 Split-Cab – Ride Together, Save Together

## 📌 About the Project

**Split-Cab** is a smart cab-sharing web application that connects people travelling on the same or similar routes, so they can share a cab and split the travelling cost.

Instead of booking separate cabs, users can start a shared ride or join an existing ride with passengers heading in the same direction. The project has a passenger app, a driver app and an admin panel, all connected to one backend.

The goal is to make daily transportation more affordable, convenient and environmentally friendly.

## 🎯 Problem Statement

Many people travel along similar routes every day but book separate cabs. This leads to:

- High travelling expenses.
- Unused seats in cabs.
- Increased traffic congestion.
- Difficulty finding people travelling in the same direction.
- Coordination and safety challenges when sharing rides.

## 💡 Our Solution

Split-Cab matches a passenger with an existing shared ride when:

- The pickup points are within about 3 km of each other.
- The drop points are within about 3 km of each other.
- The travel times are within 15 minutes of each other.
- The cab still has a free seat.

Passengers on the same ride divide the fare, and each person pays in proportion to what they would have paid riding alone.

## ✨ Key Features

### Passenger app

- **Secure login:** Register and log in with a phone number and password.
- **Book a ride:** Choose a normal or shared cab, and pick locations from a list or on the map.
- **Smart ride matching:** Find and join shared rides with a similar route and time.
- **Choose a driver:** See online drivers within 3 km. The chosen driver has 2 minutes to accept, then the ride opens to all drivers.
- **Fare splitting:** The cab fare is divided automatically, and the shares always add up to the exact total.
- **Live tracking:** Follow the cab on the map during the journey.
- **Share trip:** Send a link so family or friends can follow the ride without logging in.
- **SOS:** Alert the admin or call 112 during an active ride.
- **Women-only shared rides:** Only women passengers can see and join these rides.
- **Online payment:** Pay your share through Razorpay (test mode).
- **Ride receipt:** View, print or save a receipt as PDF after the ride.
- **Ratings:** Passengers and drivers can rate each other.

### Driver app

- Go online or offline, and share live location.
- View ride requests, then accept, start and complete rides.
- See each passenger's fare share, and rate passengers.

### Admin panel

- Approve or remove drivers. New drivers cannot take rides until approved.
- View passengers, rides, revenue and overall statistics.
- Receive SOS alerts and mark them as handled.

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, TypeScript and JavaScript, CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB with Mongoose
- **Authentication:** JSON Web Tokens (JWT), with passwords hashed using bcrypt
- **Maps:** Leaflet with OpenStreetMap
- **APIs:** OSRM (road routes and distance), Razorpay (payments), browser Geolocation (driver location)
- **Hosting:** Vercel

## 📁 Project Structure

```text
Split-Cab/
├── landing/         Home page
├── passenger-app/   Passenger web app
├── driver-app/      Driver web app
├── admin-panel/     Admin web app
├── backend/         REST API and database models
└── docs/            Run guide
```

## ⚙️ How It Works

1. Register or log in to Split-Cab.
2. Choose your pickup and drop locations.
3. Select your travel date and time.
4. Find shared rides that match your route.
5. Join a matching ride or start a new shared ride.
6. A driver accepts the ride, and you track the cab live.
7. After the ride, pay your share, view the receipt and rate the driver.

**Fare rule:** ₹30 base fare + ₹12 per km. A shared ride adds 10% to the distance for each extra passenger.

## 🚀 Run Locally

You need Node.js 18 or newer.

```bash
git clone https://github.com/anasibnyusuf313-sudo/Split-Cab.git
cd Split-Cab
npm install
npm run dev
```

| Part | Address |
|---|---|
| Home page | http://localhost:5170 |
| Passenger app | http://localhost:5173 |
| Driver app | http://localhost:5174 |
| Admin panel | http://localhost:5175 |
| API | http://localhost:5000 |

Create `backend/.env` to use your own database and payments:

```env
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
RAZORPAY_KEY_ID=your_test_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
```

Without `MONGO_URI`, the app uses a temporary database that resets on every restart. Payments need the Razorpay test keys.

## 🌍 Project Goal

To build an affordable and efficient transportation platform that encourages ride-sharing, reduces unnecessary cab bookings, and makes everyday commuting easier.

## 🔮 Future Improvements

- AI-based route matching.
- Recurring rides for daily commuters.
- Advanced fare optimization.
- ID verification for passengers and drivers.
- Phone number verification with OTP.
- Earnings chart for drivers.
- Android and iOS mobile apps.

## 👨‍💻 Project Status

✅ **Working prototype.** The passenger app, driver app, admin panel and backend are complete for the main ride flow, from booking to payment and rating. Payments run in test mode, so no real money is charged.

---

**Split-Cab – Save Money. Share Rides. Travel Smart.**

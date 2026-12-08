# Smart Cab Sharing: run guide

## One-time setup
1. Install Node.js 18+ (free) from nodejs.org.
2. In the `Split-Cab` folder run: `npm install` (installs root, backend and all three web apps).
3. Optional: copy `backend/.env.example` to `backend/.env`. With no MONGO_URI the API uses a built-in in-memory database
   (downloads a small MongoDB binary the first time, so be online once). Data resets when you restart, and demo data is re-seeded.
   For persistent data, paste a free MongoDB Atlas M0 connection string into MONGO_URI.

## Run everything
`npm run dev` starts four things:
| Part | URL |
|---|---|
| API | http://localhost:5000 |
| Passenger app | http://localhost:5173 |
| Driver app | http://localhost:5174 |
| Admin panel | http://localhost:5175 |

## Demo logins
| Role | Phone | Password |
|---|---|---|
| Admin | 9000000000 | admin123 |
| Driver (approved, 4 seats) | 9000000001 | driver123 |
| Driver (pending approval) | 9000000002 | driver123 |
| Passenger Asha | 9000000003 | pass123 |
| Passenger Rohan | 9000000004 | pass123 |

## Presentation script (about 5 minutes)
Open three browser windows side by side (passenger, driver, admin).
1. Admin: show stats, approve "Pending Driver", point out drivers can't go online until approved.
2. Driver (Ravi): go online. A seeded shared ride (Esplanade to Salt Lake Sector V) is already in the request list.
3. Passenger (Asha): shared cab, pickup Esplanade, drop Salt Lake Sector V, tap "Find matching rides", join Rohan's ride. Fares split and savings show.
4. Driver: the request now shows 2 riders. Accept, then Start ride, then Complete ride. Seat count and per-passenger shares are visible.
5. Passenger: pay the share (test mode). Admin: the rides table and revenue update.

## API summary
- Auth: POST /api/auth/register, POST /api/auth/login, GET /api/me
- Passenger: POST /api/rides, GET /api/rides/matches, POST /api/rides/:id/join, GET /api/rides/mine, POST /api/rides/:id/cancel, POST /api/rides/:id/pay
- Driver: PATCH /api/driver/online, GET /api/driver/requests, GET /api/driver/rides, POST /api/rides/:id/accept|start|complete
- Admin: GET /api/admin/stats|drivers|users|rides, PATCH /api/admin/drivers/:id/approve

## Notes
- The three web apps share files (`lib.js`, `Auth.jsx`, `Shell.jsx`, `RideMap.jsx`, `ui.css`). Edit one copy, then copy it to the others.
- Map tiles need internet (OpenStreetMap, free). Distances use straight-line x1.3 so no paid routing API is needed.
- Matching rule: pickups within about 3 km, drops within about 3 km, times within 15 minutes, seats available.

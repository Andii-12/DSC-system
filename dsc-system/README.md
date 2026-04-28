## Airport Passenger Management System (Mongolia)

Tech stack:

- Frontend: Next.js (App Router)
- Backend: Next.js API routes (Node.js runtime)
- Database: MongoDB (Mongoose)

### Getting started

1) Create `.env.local`

Copy from `.env.local.example` and set your MongoDB connection string:

```
MONGODB_URI=mongodb://127.0.0.1:27017/airport_pms
MONGODB_DB_NAME=airport_pms
```

2) Install + run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`

### Pages

- `/booking`: Excel import → Booking records table (auto generates unique 6-digit code)
- `/checkin`: Select flight (today) → remaining count → search by 6-digit code → luggage → “Хэвлэх”

### Excel import format

Your Excel file should include headers (Mongolian or English), e.g.:

- Огноо / Date
- Нислэгийн дугаар / Flight Number
- Агаарын тээвэрлэгч / Airline
- Чиглэл / Destination
- Нэр / First Name
- Овог / Last Name
- Цаг / Time

`Code` is generated automatically (unique 6 digits, never duplicated).

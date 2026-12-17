# MMS Anchorage Monitor System

Web app for an anchorage (Prima Dermaga Perkasa). A **Shipper** books cargo space and keeps its own company data. A **Master** user (the anchorage operator, who also acts as customs) can see every Shipper and decide on approvals.

The browser and the API run together. One Node server serves the pages and `/api`.

## What you can do

**Shipper**

- Keep company profile, permits, and partner contracts
- Create a booking order: vessel, schedule, barges, Form 3D, and shipping documents
- Submit the order, then chat with the operator about it
- Check weather and the Bank Indonesia exchange rate (Utilitas)

**Master**

- See all Shippers, their bookings, and a vessel calendar
- Approve or reject a booking and the later Export Document clearance
- Supervise customs steps for the mother vessel: entry to the customs area, loading permit, and loading-completion research
- Watch discharge monitoring (camera view when a crane is assigned, surveyor photos otherwise)

A new registration always creates a Shipper. Master accounts are set in the database (`users.role = 'master'`).

## Run locally

You need Node.js and MySQL. The repo does not include `backend/.env` or a database, so set those up first.

**1. Create the database** in MySQL. Pick your own password.

```sql
CREATE DATABASE pdp;
CREATE USER 'pdp_app'@'localhost' IDENTIFIED BY 'choose-a-password';
GRANT ALL PRIVILEGES ON pdp.* TO 'pdp_app'@'localhost';
```

Signup needs these two tables. Other tables are created when you open those screens.

```sql
USE pdp;

CREATE TABLE customers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255),
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer', 'master') NOT NULL DEFAULT 'customer',
  customer_id INT NULL,
  CONSTRAINT fk_users_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
);
```

**2. Create `backend/.env`** with the same database name, user, and password:

```
PDP_DB_HOST=localhost
PDP_DB_USER=pdp_app
PDP_DB_PASSWORD=choose-a-password
PDP_DB_NAME=pdp
PORT=3001
PDP_JWT_SECRET=a-long-random-string
```

**3. Start the server**

```bash
cd backend
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001) and choose **Daftar** to create a Shipper account.

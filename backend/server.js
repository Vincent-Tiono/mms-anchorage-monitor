require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const companyRoutes = require('./routes/company');
const documentsRoutes = require('./routes/documents');
const partnersRoutes = require('./routes/partners');
const weatherRoutes = require('./routes/weather');
const kursRoutes = require('./routes/kurs');
const operationRoutes = require('./routes/operation');
const vesselSchedulerRoutes = require('./routes/vesselScheduler');
const masterRoutes = require('./routes/master');
const bookingOrderRoutes = require('./routes/bookingOrder');
const notificationsRoutes = require('./routes/notifications');
const beaCukaiRoutes = require('./routes/beaCukai');
const dashboardEksporRoutes = require('./routes/dashboardEkspor');
const customerDashboardRoutes = require('./routes/customerDashboard');
const { requireAuth } = require('./middleware/auth');

const app = express();
const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:3001')
  .split(',')
  .map((o) => o.trim());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/company', requireAuth, companyRoutes);
app.use('/api/documents', requireAuth, documentsRoutes);
app.use('/api/partners', requireAuth, partnersRoutes);
app.use('/api/weather', requireAuth, weatherRoutes);
app.use('/api/kurs', requireAuth, kursRoutes);
app.use('/api/operation', requireAuth, operationRoutes);
app.use('/api/vessel-scheduler', requireAuth, vesselSchedulerRoutes);
app.use('/api/master', requireAuth, masterRoutes);
app.use('/api/booking-order', requireAuth, bookingOrderRoutes);
app.use('/api/notifications', requireAuth, notificationsRoutes);
app.use('/api/bea-cukai', requireAuth, beaCukaiRoutes);
app.use('/api/dashboard-ekspor', requireAuth, dashboardEksporRoutes);
app.use('/api/dashboard', requireAuth, customerDashboardRoutes);

app.use(express.static(path.join(__dirname, '..', 'frontend')));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`pdp backend listening on http://localhost:${PORT}`));

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const companyRoutes = require('./routes/company');
const documentsRoutes = require('./routes/documents');
const weatherRoutes = require('./routes/weather');
const { requireAuth } = require('./middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/company', requireAuth, companyRoutes);
app.use('/api/documents', requireAuth, documentsRoutes);
app.use('/api/weather', requireAuth, weatherRoutes);

app.use(express.static(path.join(__dirname, '..', 'frontend')));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`pdp backend listening on http://localhost:${PORT}`));

require('dotenv').config();
const express        = require('express');
const session        = require('express-session');
const path           = require('path');
const { initConnections, getDbStatus } = require('./utils/db');
const { programarSync }                = require('./utils/scheduler');

const authRoutes      = require('./routes/auth');
const indexRoutes     = require('./routes/index');
const vendedoresRoutes = require('./routes/vendedores');
const cajerosRoutes   = require('./routes/cajeros');
const productosRoutes = require('./routes/productos');
const clientesRoutes  = require('./routes/clientes');
const usuariosRoutes  = require('./routes/usuarios');

const app  = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000  // 8 horas
  }
}));

// dbStatus disponible en todas las vistas sin pasarlo por cada controlador
app.use((req, res, next) => {
  res.locals.dbStatus = getDbStatus();
  next();
});

app.use('/auth',       authRoutes);
app.use('/',           indexRoutes);
app.use('/vendedores', vendedoresRoutes);
app.use('/cajeros',    cajerosRoutes);
app.use('/productos',  productosRoutes);
app.use('/clientes',   clientesRoutes);
app.use('/usuarios',   usuariosRoutes);

app.use((req, res) => {
  res.status(404).render('pages/404', { titulo: 'Página no encontrada', usuario: req.session?.usuario || null });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('pages/500', {
    titulo: 'Error del servidor',
    usuario: req.session?.usuario || null,
    detalle: process.env.NODE_ENV !== 'production' ? err.message : null
  });
});

async function start() {
  await initConnections();
  programarSync();
  app.listen(PORT, () => {
    console.log(`\n🚀  DashBoard Laura en: http://localhost:${PORT}`);
    console.log(`📌  Entorno: ${process.env.NODE_ENV || 'development'}\n`);
  });
}

start().catch(err => {
  console.error('Error al iniciar:', err.message);
  process.exit(1);
});

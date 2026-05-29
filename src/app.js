'use strict';
const express  = require('express');
const session  = require('express-session');
const path     = require('path');
const { getDbStatus } = require('./utils/db');

const authRoutes       = require('./routes/auth');
const indexRoutes      = require('./routes/index');
const vendedoresRoutes = require('./routes/vendedores');
const cajerosRoutes    = require('./routes/cajeros');
const productosRoutes  = require('./routes/productos');
const clientesRoutes   = require('./routes/clientes');
const usuariosRoutes   = require('./routes/usuarios');
const auditoriaRoutes  = require('./routes/auditoria');

const { notFound, serverError } = require('./middleware/errors');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret:            process.env.SESSION_SECRET || 'dev-secret',
  resave:            false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000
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
app.use('/auditoria',  auditoriaRoutes);

app.use(notFound);
app.use(serverError);

module.exports = app;

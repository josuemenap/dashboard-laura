-- ============================================================
-- DashBoard Laura — MSSQL Express (DESKTOP-9QU7S3B\SQLEXPRESS)
--
-- ARQUITECTURA DE BASES DE DATOS:
--
--   dashboard_laura   ← tablas exclusivas del dashboard (este archivo)
--   tsido_logic       ← espejo failover del ERP Principal (ver abajo)
--   tsido_logic_ghio  ← espejo failover del ERP Ghio     (ver abajo)
--
-- ┌──────────────────────────────────────────────────────────┐
-- │  BDs espejo (tsido_logic, tsido_logic_ghio)              │
-- │  • Estructura IDÉNTICA a MySQL (mismos nombres de tabla) │
-- │  • Se sincronizan desde MySQL vía writeBusiness()        │
-- │  • Solo se consultan cuando MySQL no responde (failover) │
-- │  • Script de creación: generar desde MySQL con:          │
-- │    mysqldump --no-data tsido_logic > schema_erp.sql      │
-- │    Luego adaptar sintaxis MySQL → MSSQL                  │
-- └──────────────────────────────────────────────────────────┘
--
-- Este archivo SOLO crea las tablas de dashboard_laura.
-- Ejecutar: node src/utils/setup-db.js
-- ============================================================

USE dashboard_laura;
GO

-- ============================================================
-- TABLAS DE SEGURIDAD Y ACCESO
-- ============================================================

IF OBJECT_ID('roles','U') IS NULL
CREATE TABLE roles (
  id          INT IDENTITY(1,1) PRIMARY KEY,
  nombre      VARCHAR(50)  NOT NULL UNIQUE,
  descripcion VARCHAR(255) NULL
);
GO

IF OBJECT_ID('roles','U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM roles)
INSERT INTO roles (nombre, descripcion) VALUES
  ('admin',      'Acceso total al sistema y gestión de usuarios'),
  ('gerente',    'Todos los módulos de métricas y exportación'),
  ('supervisor', 'Su equipo de vendedores, cajeros y productos'),
  ('vendedor',   'Solo sus propias métricas de ventas'),
  ('almacen',    'Solo módulo de productos');
GO

IF OBJECT_ID('usuarios','U') IS NULL
CREATE TABLE usuarios (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  nombre        VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  rol           VARCHAR(50)  NOT NULL DEFAULT 'vendedor',
  activo        BIT          NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL DEFAULT GETDATE(),
  last_login    DATETIME     NULL,
  CONSTRAINT fk_usuario_rol FOREIGN KEY (rol) REFERENCES roles(nombre)
);
GO

-- Usuario admin inicial.
-- Hash generado con: node -e "require('bcrypt').hash('Admin2025!',12).then(console.log)"
-- Cambiar contraseña en producción.
IF NOT EXISTS (SELECT 1 FROM usuarios WHERE email = 'admin@empresa.com')
INSERT INTO usuarios (nombre, email, password_hash, rol)
VALUES ('Administrador', 'admin@empresa.com',
        '$2b$12$QVLAYmSqgUmSRUi3WIbdy.K7y6QQ14oLUYvhOWA9UXlnFCTSIvsYa', 'admin');
GO

-- ============================================================
-- HISTORIAL DE SINCRONIZACION (una fila por ejecucion de sync)
-- ============================================================

IF OBJECT_ID('sync_log','U') IS NULL
CREATE TABLE sync_log (
  id           INT IDENTITY(1,1) PRIMARY KEY,
  ejecutado_at DATETIME NOT NULL DEFAULT GETDATE(),
  duracion_seg FLOAT        NULL,
  tablas_ok    INT      NOT NULL DEFAULT 0,
  tablas_error INT      NOT NULL DEFAULT 0,
  filas_nuevas INT      NOT NULL DEFAULT 0,
  resumen      VARCHAR(MAX) NULL
);
GO

-- ============================================================
-- TABLAS DE ANALISIS DEL DASHBOARD (exclusivas, no en MySQL)
-- Agregar aqui futuras tablas propias: alertas, metas, config.
-- ============================================================

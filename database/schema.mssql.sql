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
-- AUDITORIA DE CAMBIOS
-- Registra INSERT / UPDATE / DELETE en tablas críticas.
-- Populada por triggers (TR_usuarios_auditoria, etc.)
-- El campo `usuario` se llena desde CONTEXT_INFO (usuario de app)
-- con fallback a SYSTEM_USER (usuario de BD).
-- ============================================================

IF OBJECT_ID('auditoria_cambios','U') IS NULL
CREATE TABLE auditoria_cambios (
  id                INT IDENTITY(1,1) PRIMARY KEY,
  tabla_modificada  VARCHAR(100)  NOT NULL,
  accion            VARCHAR(10)   NOT NULL,   -- INSERT | UPDATE | DELETE
  registro_anterior VARCHAR(MAX)  NULL,        -- campo=valor,... (sin password_hash)
  registro_nuevo    VARCHAR(MAX)  NULL,
  usuario           VARCHAR(150)  NULL,
  fecha_hora        DATETIME      NOT NULL DEFAULT GETDATE()
);
GO

IF OBJECT_ID('TR_usuarios_auditoria','TR') IS NOT NULL
  DROP TRIGGER TR_usuarios_auditoria;
GO

CREATE TRIGGER TR_usuarios_auditoria
ON usuarios
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  DECLARE @accion   VARCHAR(10);
  DECLARE @appUser  VARCHAR(150);
  DECLARE @anterior VARCHAR(MAX) = NULL;
  DECLARE @nuevo    VARCHAR(MAX) = NULL;

  IF EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted)
    SET @accion = 'UPDATE';
  ELSE IF EXISTS (SELECT 1 FROM inserted)
    SET @accion = 'INSERT';
  ELSE
    SET @accion = 'DELETE';

  DECLARE @rawCtx VARBINARY(128) = CONTEXT_INFO();
  IF @rawCtx IS NOT NULL AND @rawCtx <> 0x
    SET @appUser = LTRIM(RTRIM(REPLACE(CAST(@rawCtx AS VARCHAR(128)), CHAR(0), '')));
  IF @appUser IS NULL OR @appUser = ''
    SET @appUser = SYSTEM_USER;

  SELECT @anterior =
    'id='           + CAST(id AS VARCHAR(10))
    + ',nombre='    + ISNULL(nombre, '')
    + ',email='     + ISNULL(email, '')
    + ',rol='       + ISNULL(rol, '')
    + ',activo='    + CAST(activo AS VARCHAR(1))
    + ',created_at='+ CONVERT(VARCHAR(19), created_at, 120)
    + ',last_login='+ ISNULL(CONVERT(VARCHAR(19), last_login, 120), 'NULL')
  FROM deleted;

  SELECT @nuevo =
    'id='           + CAST(id AS VARCHAR(10))
    + ',nombre='    + ISNULL(nombre, '')
    + ',email='     + ISNULL(email, '')
    + ',rol='       + ISNULL(rol, '')
    + ',activo='    + CAST(activo AS VARCHAR(1))
    + ',created_at='+ CONVERT(VARCHAR(19), created_at, 120)
    + ',last_login='+ ISNULL(CONVERT(VARCHAR(19), last_login, 120), 'NULL')
  FROM inserted;

  -- Incluir hash real de contraseña cuando cambió o fue creada.
  -- El frontend lo enmascara por defecto; solo admin puede revelarlo.
  DECLARE @pwdChanged   BIT          = 0;
  DECLARE @hashNuevo    VARCHAR(255) = NULL;
  DECLARE @hashAnterior VARCHAR(255) = NULL;

  IF @accion = 'INSERT'
  BEGIN
    SET @pwdChanged = 1;
    SELECT @hashNuevo = password_hash FROM inserted;
  END
  ELSE IF @accion = 'UPDATE'
    SELECT @pwdChanged   = CASE WHEN d.password_hash <> i.password_hash THEN 1 ELSE 0 END,
           @hashAnterior = d.password_hash,
           @hashNuevo    = i.password_hash
    FROM deleted d JOIN inserted i ON d.id = i.id;

  IF @pwdChanged = 1
  BEGIN
    IF @nuevo    IS NOT NULL SET @nuevo    = @nuevo    + ',contraseña=' + ISNULL(@hashNuevo,    '');
    IF @anterior IS NOT NULL SET @anterior = @anterior + ',contraseña=' + ISNULL(@hashAnterior, '');
  END

  INSERT INTO auditoria_cambios
    (tabla_modificada, accion, registro_anterior, registro_nuevo, usuario, fecha_hora)
  VALUES
    ('usuarios', @accion, @anterior, @nuevo, @appUser, GETDATE());
END;
GO

-- ============================================================
-- TABLAS DE ANALISIS DEL DASHBOARD (exclusivas, no en MySQL)
-- Agregar aqui futuras tablas propias: alertas, metas, config.
-- ============================================================

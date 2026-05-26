-- ============================================================
-- DashBoard Laura — MySQL (servidor principal, business DB)
-- ============================================================

CREATE DATABASE IF NOT EXISTS dashboard_laura_negocio
  CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;

USE dashboard_laura_negocio;

-- ── Vendedores ────────────────────────────────────────────────
CREATE TABLE vendedores (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  codigo       VARCHAR(20)    NOT NULL UNIQUE,
  nombre       VARCHAR(100)   NOT NULL,
  meta_mensual DECIMAL(15,2)  NULL,
  activo       TINYINT(1)     NOT NULL DEFAULT 1,
  created_at   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Cajeros ───────────────────────────────────────────────────
CREATE TABLE cajeros (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  codigo     VARCHAR(20)  NOT NULL UNIQUE,
  nombre     VARCHAR(100) NOT NULL,
  activo     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Clientes ──────────────────────────────────────────────────
CREATE TABLE clientes (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  codigo     VARCHAR(30)  NULL,
  nombre     VARCHAR(150) NOT NULL,
  email      VARCHAR(150) NULL,
  telefono   VARCHAR(30)  NULL,
  tipo       VARCHAR(20)  NOT NULL DEFAULT 'regular',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Productos ─────────────────────────────────────────────────
CREATE TABLE productos (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  codigo     VARCHAR(30)   NOT NULL UNIQUE,
  nombre     VARCHAR(150)  NOT NULL,
  categoria  VARCHAR(80)   NULL,
  precio     DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  costo      DECIMAL(15,2) NULL,
  stock      INT           NOT NULL DEFAULT 0,
  activo     TINYINT(1)    NOT NULL DEFAULT 1,
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Ventas ────────────────────────────────────────────────────
CREATE TABLE ventas (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  fecha       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cliente_id  INT           NULL,
  vendedor_id INT           NULL,
  subtotal    DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  descuento   DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  total       DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  estado      VARCHAR(20)   NOT NULL DEFAULT 'completada',
  CONSTRAINT fk_venta_cliente  FOREIGN KEY (cliente_id)  REFERENCES clientes(id)  ON DELETE SET NULL,
  CONSTRAINT fk_venta_vendedor FOREIGN KEY (vendedor_id) REFERENCES vendedores(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Detalle de venta ──────────────────────────────────────────
CREATE TABLE detalle_venta (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  venta_id        INT           NOT NULL,
  producto_id     INT           NOT NULL,
  cantidad        INT           NOT NULL DEFAULT 1,
  precio_unitario DECIMAL(15,2) NOT NULL,
  subtotal        DECIMAL(15,2) NOT NULL,
  CONSTRAINT fk_detalle_venta    FOREIGN KEY (venta_id)    REFERENCES ventas(id)    ON DELETE CASCADE,
  CONSTRAINT fk_detalle_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Transacciones de caja ─────────────────────────────────────
CREATE TABLE transacciones (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  fecha      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cajero_id  INT           NOT NULL,
  tipo       VARCHAR(20)   NOT NULL DEFAULT 'venta',
  monto      DECIMAL(15,2) NOT NULL,
  referencia VARCHAR(50)   NULL,
  CONSTRAINT fk_trans_cajero FOREIGN KEY (cajero_id) REFERENCES cajeros(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Índices ───────────────────────────────────────────────────
CREATE INDEX idx_ventas_fecha       ON ventas(fecha);
CREATE INDEX idx_ventas_vendedor    ON ventas(vendedor_id);
CREATE INDEX idx_trans_fecha        ON transacciones(fecha);
CREATE INDEX idx_trans_cajero       ON transacciones(cajero_id);
CREATE INDEX idx_detalle_venta      ON detalle_venta(venta_id);
CREATE INDEX idx_detalle_producto   ON detalle_venta(producto_id);

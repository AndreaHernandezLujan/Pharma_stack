const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// ================= CONEXIÓN A BASE DE DATOS =================
// Funciona tanto en LOCAL como en RENDER
const pool = new Pool({
    connectionString: process.env.DATABASE_URL || "postgresql://postgres:Andrea@localhost:5432/pharma_stack",
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

const JWT_SECRET = process.env.JWT_SECRET || "pharmastack_secret_key_2026";

// ================= FUNCIONES AUXILIARES =================
function sanitizeString(str) {
    if (!str) return '';
    return str.replace(/[<>]/g, '').trim();
}

function verificarToken(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: "Token no proporcionado" });
    const token = authHeader.split(' ')[1];
    try {
        req.usuario = jwt.verify(token, JWT_SECRET);
        next();
    } catch (error) {
        res.status(403).json({ error: "Token inválido" });
    }
}

// ================= LOGIN =================
app.post("/auth/login", async (req, res) => {
    try {
        const { username, password } = req.body;
        const usernameSanitized = sanitizeString(username);
        
        const result = await pool.query(
            `SELECT u.*, e.nombre, e.email, r.nombre_rol, r.id_rol
             FROM usuarios u
             LEFT JOIN empleados e ON u.id_usuario = e.id_usuario
             LEFT JOIN roles r ON u.id_rol = r.id_rol
             WHERE u.username = $1 AND u.activo = true`,
            [usernameSanitized]
        );
        
        if (result.rows.length === 0) {
            return res.status(401).json({ error: "Usuario no encontrado" });
        }
        
        const usuario = result.rows[0];
        const passwordValida = await bcrypt.compare(password, usuario.password_hash);
        
        if (!passwordValida) {
            return res.status(401).json({ error: "Contraseña incorrecta" });
        }
        
        const token = jwt.sign(
            { 
                id_usuario: usuario.id_usuario, 
                username: usuario.username, 
                nombre_rol: usuario.nombre_rol, 
                id_rol: usuario.id_rol,
                email: usuario.email || usuario.username,
                nombre_completo: usuario.nombre || usuario.username
            },
            JWT_SECRET,
            { expiresIn: "8h" }
        );
        
        res.json({
            success: true,
            token: token,
            usuario: {
                id: usuario.id_usuario,
                username: usuario.username,
                nombre: usuario.nombre || usuario.username,
                rol: usuario.nombre_rol || "Farmacéutico",
                email: usuario.email || usuario.username
            }
        });
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ error: error.message });
    }
});

// ================= MEDICAMENTOS =================
app.get("/medicamentos", verificarToken, async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM medicamentos ORDER BY id");
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener medicamentos" });
    }
});

app.get("/medicamentos/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const result = await pool.query("SELECT * FROM medicamentos WHERE id = $1", [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Medicamento no encontrado" });
        }
        res.json(result.rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener medicamento" });
    }
});

app.post("/medicamentos", verificarToken, async (req, res) => {
    try {
        const { nombre, tipo, precio, cantidad, stock_minimo, fecha_caducidad } = req.body;
        
        if (parseFloat(precio) <= 0) {
            return res.status(400).json({ error: "El precio debe ser mayor a 0" });
        }
        
        if (parseInt(cantidad) < 0) {
            return res.status(400).json({ error: "La cantidad no puede ser negativa" });
        }
        
        const result = await pool.query(
            `INSERT INTO medicamentos (nombre, tipo, precio, cantidad, stock_minimo, fecha_caducidad)
            VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
            [sanitizeString(nombre), sanitizeString(tipo), parseFloat(precio), parseInt(cantidad), parseInt(stock_minimo) || 5, fecha_caducidad || null]
        );
        
        res.json({ mensaje: "Medicamento agregado correctamente", medicamento: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al agregar medicamento" });
    }
});

app.put("/medicamentos/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { nombre, tipo, precio, cantidad, stock_minimo, fecha_caducidad } = req.body;
        
        if (parseFloat(precio) <= 0) {
            return res.status(400).json({ error: "El precio debe ser mayor a 0" });
        }
        
        if (parseInt(cantidad) < 0) {
            return res.status(400).json({ error: "La cantidad no puede ser negativa" });
        }
        
        const existe = await pool.query("SELECT * FROM medicamentos WHERE id = $1", [id]);
        if (existe.rows.length === 0) {
            return res.status(404).json({ error: "Medicamento no encontrado" });
        }
        
        const result = await pool.query(
            `UPDATE medicamentos SET nombre=$1, tipo=$2, precio=$3, cantidad=$4, stock_minimo=$5, fecha_caducidad=$6
            WHERE id=$7 RETURNING *`,
            [sanitizeString(nombre), sanitizeString(tipo), parseFloat(precio), parseInt(cantidad), parseInt(stock_minimo) || 5, fecha_caducidad || null, id]
        );
        
        res.json({ mensaje: "Medicamento actualizado", medicamento: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al actualizar medicamento" });
    }
});

app.delete("/medicamentos/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        
        const existe = await pool.query("SELECT * FROM medicamentos WHERE id = $1", [id]);
        if (existe.rows.length === 0) {
            return res.status(404).json({ error: "Medicamento no encontrado" });
        }
        
        await pool.query("DELETE FROM medicamentos WHERE id=$1", [id]);
        res.json({ mensaje: "Medicamento eliminado" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al eliminar medicamento" });
    }
});

// ================= VENTAS =================
app.post("/ventas", verificarToken, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const { medicamento, cantidad, precio } = req.body;
        
        const stockResult = await client.query(
            "SELECT id, nombre, cantidad, precio FROM medicamentos WHERE id = $1 FOR UPDATE",
            [parseInt(medicamento)]
        );
        
        if (stockResult.rows.length === 0) {
            throw new Error("Medicamento no encontrado");
        }
        
        const med = stockResult.rows[0];
        const cantidadVenta = parseInt(cantidad);
        
        if (cantidadVenta > 10) {
            throw new Error("No se pueden vender más de 10 unidades por transacción");
        }
        
        if (med.cantidad < cantidadVenta) {
            throw new Error(`Stock insuficiente. Disponible: ${med.cantidad}`);
        }
        
        if (parseFloat(precio) < med.precio * 0.5) {
            throw new Error("El precio de venta no puede ser menor al 50% del precio original");
        }
        
        await client.query(
            `INSERT INTO ventas (medicamento_id, cantidad, precio, fecha) VALUES ($1,$2,$3,NOW())`,
            [parseInt(medicamento), cantidadVenta, parseFloat(precio)]
        );
        
        const updateResult = await client.query(
            "UPDATE medicamentos SET cantidad = cantidad - $1 WHERE id = $2 RETURNING cantidad",
            [cantidadVenta, parseInt(medicamento)]
        );
        
        await client.query("COMMIT");
        
        res.json({
            mensaje: "Venta registrada exitosamente",
            medicamento: sanitizeString(med.nombre),
            stock_anterior: med.cantidad,
            stock_nuevo: updateResult.rows[0].cantidad
        });
    } catch (error) {
        await client.query("ROLLBACK");
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

app.get("/ventas", verificarToken, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT v.*, m.nombre as medicamento_nombre
            FROM ventas v
            INNER JOIN medicamentos m ON v.medicamento_id = m.id
            ORDER BY v.fecha DESC
            LIMIT 1000
        `);
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener ventas" });
    }
});

// ================= CLIENTES =================
app.get("/clientes", verificarToken, async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM clientes ORDER BY id");
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener clientes" });
    }
});

app.get("/clientes/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const result = await pool.query("SELECT * FROM clientes WHERE id = $1", [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }
        res.json(result.rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener cliente" });
    }
});

app.post("/clientes", verificarToken, async (req, res) => {
    try {
        const { nombre, apellido_paterno, apellido_materno, telefono, email, direccion } = req.body;
        
        const result = await pool.query(
            `INSERT INTO clientes (nombre, apellido_paterno, apellido_materno, telefono, email, direccion)
            VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
            [sanitizeString(nombre), sanitizeString(apellido_paterno), sanitizeString(apellido_materno), telefono || null, email || null, sanitizeString(direccion)]
        );
        
        res.json({ mensaje: "Cliente agregado", cliente: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al agregar cliente" });
    }
});

app.put("/clientes/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { nombre, apellido_paterno, apellido_materno, telefono, email, direccion } = req.body;
        
        const existe = await pool.query("SELECT * FROM clientes WHERE id = $1", [id]);
        if (existe.rows.length === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }
        
        const result = await pool.query(
            `UPDATE clientes 
            SET nombre = $1, apellido_paterno = $2, apellido_materno = $3, telefono = $4, email = $5, direccion = $6
            WHERE id = $7 RETURNING *`,
            [sanitizeString(nombre), sanitizeString(apellido_paterno), sanitizeString(apellido_materno), telefono || null, email || null, sanitizeString(direccion), id]
        );
        
        res.json({ mensaje: "Cliente actualizado", cliente: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al actualizar cliente" });
    }
});

app.delete("/clientes/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        
        const existe = await pool.query("SELECT * FROM clientes WHERE id = $1", [id]);
        if (existe.rows.length === 0) {
            return res.status(404).json({ error: "Cliente no encontrado" });
        }
        
        await pool.query("DELETE FROM clientes WHERE id=$1", [id]);
        res.json({ mensaje: "Cliente eliminado" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al eliminar cliente" });
    }
});

// ================= PROVEEDORES =================
app.get("/proveedores", verificarToken, async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM proveedores ORDER BY id");
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener proveedores" });
    }
});

app.get("/proveedores/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const result = await pool.query("SELECT * FROM proveedores WHERE id = $1", [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Proveedor no encontrado" });
        }
        res.json(result.rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al obtener proveedor" });
    }
});

app.post("/proveedores", verificarToken, async (req, res) => {
    try {
        const { nombre_empresa, contacto_nombre, contacto_apellido_paterno, contacto_apellido_materno, telefono, email, direccion } = req.body;
        
        const result = await pool.query(
            `INSERT INTO proveedores (nombre_empresa, contacto_nombre, contacto_apellido_paterno, contacto_apellido_materno, telefono, email, direccion)
            VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
            [sanitizeString(nombre_empresa), sanitizeString(contacto_nombre), sanitizeString(contacto_apellido_paterno), sanitizeString(contacto_apellido_materno), telefono || null, email || null, sanitizeString(direccion)]
        );
        
        res.json({ mensaje: "Proveedor agregado", proveedor: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al agregar proveedor" });
    }
});

app.put("/proveedores/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { nombre_empresa, contacto_nombre, contacto_apellido_paterno, contacto_apellido_materno, telefono, email, direccion } = req.body;
        
        const existe = await pool.query("SELECT * FROM proveedores WHERE id = $1", [id]);
        if (existe.rows.length === 0) {
            return res.status(404).json({ error: "Proveedor no encontrado" });
        }
        
        const result = await pool.query(
            `UPDATE proveedores 
            SET nombre_empresa = $1, contacto_nombre = $2, contacto_apellido_paterno = $3, contacto_apellido_materno = $4, 
                telefono = $5, email = $6, direccion = $7
            WHERE id = $8 RETURNING *`,
            [sanitizeString(nombre_empresa), sanitizeString(contacto_nombre), sanitizeString(contacto_apellido_paterno), sanitizeString(contacto_apellido_materno), telefono || null, email || null, sanitizeString(direccion), id]
        );
        
        res.json({ mensaje: "Proveedor actualizado", proveedor: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al actualizar proveedor" });
    }
});

app.delete("/proveedores/:id", verificarToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        
        const existe = await pool.query("SELECT * FROM proveedores WHERE id = $1", [id]);
        if (existe.rows.length === 0) {
            return res.status(404).json({ error: "Proveedor no encontrado" });
        }
        
        await pool.query("DELETE FROM proveedores WHERE id=$1", [id]);
        res.json({ mensaje: "Proveedor eliminado" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al eliminar proveedor" });
    }
});

// ================= REPORTES =================
app.get("/reportes/stock-bajo", verificarToken, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT id, nombre, tipo, cantidad, stock_minimo, precio,
                   (cantidad::float / NULLIF(stock_minimo, 0) * 100) as porcentaje_stock
            FROM medicamentos 
            WHERE cantidad <= stock_minimo
            ORDER BY (cantidad::float / NULLIF(stock_minimo, 0)) ASC
        `);
        res.json({
            titulo: "Productos con Stock Bajo",
            fecha_generacion: new Date(),
            total_productos_criticos: result.rows.length,
            productos: result.rows
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al generar reporte" });
    }
});

app.get("/reportes/top-vendidos", verificarToken, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT m.id, m.nombre, m.tipo, 
                   SUM(v.cantidad) as total_vendido,
                   COUNT(v.id) as numero_ventas,
                   SUM(v.cantidad * v.precio) as ingresos_totales
            FROM medicamentos m
            INNER JOIN ventas v ON m.id = v.medicamento_id
            GROUP BY m.id, m.nombre, m.tipo
            ORDER BY total_vendido DESC
            LIMIT 10
        `);
        res.json({
            titulo: "Top 10 Productos Más Vendidos",
            fecha_generacion: new Date(),
            productos: result.rows
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al generar reporte" });
    }
});

app.get("/reportes/ventas-periodo", verificarToken, async (req, res) => {
    try {
        const dias = parseInt(req.query.dias) || 30;
        
        const result = await pool.query(`
            SELECT 
                DATE(v.fecha) as fecha,
                COUNT(v.id) as total_ventas,
                SUM(v.cantidad) as unidades_vendidas,
                SUM(v.cantidad * v.precio) as ingresos_totales,
                AVG(v.precio) as precio_promedio
            FROM ventas v
            WHERE v.fecha >= CURRENT_DATE - INTERVAL '${dias} days'
            GROUP BY DATE(v.fecha)
            ORDER BY fecha DESC
        `);
        
        const totales = await pool.query(`
            SELECT 
                COUNT(v.id) as total_ventas_periodo,
                SUM(v.cantidad) as total_unidades,
                SUM(v.cantidad * v.precio) as ingreso_total_periodo
            FROM ventas v
            WHERE v.fecha >= CURRENT_DATE - INTERVAL '${dias} days'
        `);
        
        res.json({
            titulo: `Reporte de Ventas - Últimos ${dias} días`,
            fecha_generacion: new Date(),
            periodo_dias: dias,
            resumen: totales.rows[0],
            ventas_por_dia: result.rows
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al generar reporte" });
    }
});

app.get("/reportes/proximos-caducar", verificarToken, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT id, nombre, tipo, cantidad, fecha_caducidad,
                   (fecha_caducidad - CURRENT_DATE) as dias_para_caducar,
                   precio
            FROM medicamentos 
            WHERE fecha_caducidad IS NOT NULL 
              AND fecha_caducidad BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
            ORDER BY dias_para_caducar ASC
        `);
        res.json({
            titulo: "Productos Próximos a Caducar (30 días)",
            fecha_generacion: new Date(),
            total_productos: result.rows.length,
            productos: result.rows
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al generar reporte" });
    }
});

app.get("/reportes/rentabilidad", verificarToken, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT 
                m.id,
                m.nombre,
                m.tipo,
                m.precio as precio_venta,
                COALESCE(AVG(v.precio), 0) as precio_promedio_vendido,
                COUNT(v.id) as veces_vendido,
                SUM(v.cantidad) as unidades_vendidas,
                SUM(v.cantidad * v.precio) as ingreso_total,
                CASE 
                    WHEN COUNT(v.id) > 0 THEN 
                        ((SUM(v.cantidad * v.precio) / NULLIF(SUM(v.cantidad), 0)) / m.precio * 100)
                    ELSE 0
                END as porcentaje_rentabilidad
            FROM medicamentos m
            LEFT JOIN ventas v ON m.id = v.medicamento_id
            GROUP BY m.id, m.nombre, m.tipo, m.precio
            HAVING COUNT(v.id) > 0
            ORDER BY porcentaje_rentabilidad DESC
        `);
        res.json({
            titulo: "Reporte de Rentabilidad por Producto",
            fecha_generacion: new Date(),
            productos: result.rows
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al generar reporte" });
    }
});

// ================= INICIAR SERVIDOR =================
app.listen(PORT, () => {
    console.log(`✅ Servidor en http://localhost:${PORT}`);
    console.log(`🌐 http://localhost:${PORT}/login.html`);
});
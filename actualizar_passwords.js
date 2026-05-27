const bcrypt = require('bcrypt');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER || "postgres",
    host: process.env.DB_HOST || "localhost",
    database: process.env.DB_NAME || "pharma_stack",
    password: process.env.DB_PASSWORD || "Andrea",
    port: parseInt(process.env.DB_PORT) || 5432
});

async function actualizarPasswords() {
    try {
        const password = 'pharma123';
        const saltRounds = 12; // Aumentado para mayor seguridad
        const hash = await bcrypt.hash(password, saltRounds);
        
        console.log('Hash generado:', hash);
        
        // Verificar que los usuarios existen
        const usuariosResult = await pool.query(
            "SELECT username FROM usuarios WHERE username IN ('admin', 'maria.garcia', 'carlos.rodriguez', 'ana.sanchez')"
        );
        
        if (usuariosResult.rows.length === 0) {
            console.log('⚠️ No se encontraron usuarios para actualizar');
            return;
        }
        
        const result = await pool.query(
            "UPDATE usuarios SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE username IN ('admin', 'maria.garcia', 'carlos.rodriguez', 'ana.sanchez') RETURNING username",
            [hash]
        );
        
        console.log(`✅ Contraseñas actualizadas para ${result.rows.length} usuarios`);
        console.log('Usuarios actualizados:', result.rows.map(u => u.username).join(', '));
        
    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await pool.end();
    }
}

// Ejecutar solo si se llama directamente
if (require.main === module) {
    actualizarPasswords();
}

module.exports = actualizarPasswords;
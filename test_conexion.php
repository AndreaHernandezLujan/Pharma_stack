<?php
require_once 'conexion.php';

echo "<h2>Estado de la conexión:</h2>";
echo "<p>" . $bd->getMensaje() . "</p>";

if ($conexion) {
    echo "<h2>✅ Conexión exitosa a pharma_stack</h2>";
} else {
    echo "<h2>❌ Error de conexión</h2>";
}
?>
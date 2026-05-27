<?php
// conexion.php - Conexión segura a PostgreSQL para PHARMASTACK

class ConexionBD {
    private $dsn;
    private $username;
    private $password;
    private $conexion;
    private $mensaje;
    
    // Configuración desde variables de entorno (más seguro)
    private $host;
    private $port;
    private $dbname;

    public function __construct() {
        // Configuración para PostgreSQL
        $this->host = getenv('DB_HOST') ?: 'localhost';
        $this->port = getenv('DB_PORT') ?: '5432';
        $this->dbname = getenv('DB_NAME') ?: 'pharma_stack';
        $this->username = getenv('DB_USER') ?: 'postgres';
        $this->password = getenv('DB_PASSWORD') ?: 'Andrea';
        
        // DSN para PostgreSQL
        $this->dsn = "pgsql:host={$this->host};port={$this->port};dbname={$this->dbname};options='--client_encoding=UTF8'";
        
        try { 
            $this->conexion = new PDO($this->dsn, $this->username, $this->password);
            $this->conexion->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $this->conexion->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
            $this->conexion->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
            $this->conexion->exec("SET NAMES 'UTF8'");
            $this->conexion->exec("SET TIME ZONE 'America/Mexico_City'");
            $this->mensaje = "Conexión exitosa a PostgreSQL";
        }
        catch(PDOException $e) {
            $this->mensaje = "Error de conexión: " . $e->getMessage();
            $this->conexion = null;
            error_log("Error de conexión a BD: " . $e->getMessage());
        }
    }

    public function __destruct() {
        $this->conexion = null;
    }

    public function getConexion() {
        return $this->conexion;
    }

    public function getMensaje() {
        return $this->mensaje;
    }
    
    // Método para sanitizar strings
    public function sanitizar($input) {
        if (is_null($input)) return null;
        if (is_numeric($input)) return $input;
        return htmlspecialchars(strip_tags(trim($input)), ENT_QUOTES, 'UTF-8');
    }
}

// Crear instancia de conexión
$bd = new ConexionBD();
$conexion = $bd->getConexion();

// No mostrar mensaje en producción
if (getenv('ENVIRONMENT') === 'development') {
    // echo $bd->getMensaje();
}
?>
//const API = "http://localhost:3000";
const API = "https://pharmastack-app.onrender.com";
let token = localStorage.getItem('token');
let usuarioActual = JSON.parse(localStorage.getItem('usuario') || '{}');

function sanitizeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function validarInput(input, tipo = 'text') {
    if (!input) return '';
    const sanitizado = input.replace(/[<>]/g, '');
    if (tipo === 'number') {
        return isNaN(parseFloat(sanitizado)) ? 0 : parseFloat(sanitizado);
    }
    if (tipo === 'email') {
        const emailRegex = /^[^\s@]+@([^\s@.,]+\.)+[^\s@.,]{2,}$/;
        return emailRegex.test(sanitizado) ? sanitizado : '';
    }
    return sanitizado.trim();
}

async function fetchAuth(url, options = {}) {
    const currentToken = localStorage.getItem('token');
    if (!currentToken) { 
        window.location.href = 'login.html'; 
        throw new Error('No autorizado'); 
    }
    
    const response = await fetch(url, {
        ...options,
        headers: { 
            'Content-Type': 'application/json', 
            'Authorization': `Bearer ${currentToken}`, 
            ...options.headers 
        }
    });
    
    if (response.status === 401) { 
        localStorage.clear(); 
        window.location.href = 'login.html'; 
        throw new Error('Sesión expirada'); 
    }
    return response;
}

function cerrarSesion() { 
    localStorage.clear(); 
    window.location.href = 'login.html'; 
}

function mostrarInfoUsuario() {
    const containerUser = document.querySelector('.container-user');
    if (containerUser && usuarioActual.nombre) {
        const nombreSanitizado = sanitizeHTML(usuarioActual.nombre);
        const rolSanitizado = sanitizeHTML(usuarioActual.rol || 'Usuario');
        
        containerUser.innerHTML = `<div style="display: flex; align-items: center; gap: 10px;">
            <i class="fa-solid fa-user-circle"></i>
            <div><div style="font-size: 14px;">${nombreSanitizado}</div>
            <div style="font-size: 12px; color: #4CAF50;">${rolSanitizado}</div></div>
            <button onclick="cerrarSesion()" style="background: #f44336; color: white; border: none; padding: 8px 15px; border-radius: 5px; cursor: pointer;">Salir</button>
        </div>`;
    }
}

function aplicarPermisosVisuales() {
    const rol = usuarioActual.rol;
    
    const farmaSecciones = ['seccionAgregarMedicamento', 'seccionBuscarNombre', 'seccionBuscarId', 'seccionInventario', 'seccionModificarMedicamento', 'seccionClientes', 'seccionProveedores', 'panelAlertas'];
    const ventasSecciones = ['seccionRegistrarVenta', 'seccionHistorialVentas'];
    
    const todas = [...farmaSecciones, ...ventasSecciones];
    todas.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
    
    if (rol === 'Administrador') {
        todas.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'block'; });
    } 
    else if (rol === 'Farmacéutico') {
        farmaSecciones.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'block'; });
    }
    else if (rol === 'Cajero') {
        ventasSecciones.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'block'; });
        ['seccionBuscarNombre', 'seccionBuscarId'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'block'; });
    }
    else {
        farmaSecciones.forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'block'; });
    }
}

async function verificarAlertas() {
    try {
        const res = await fetchAuth(API + "/medicamentos");
        const medicamentos = await res.json();
        const alertas = [];
        const fechaActual = new Date();
        
        medicamentos.forEach(med => {
            const nombreSanitizado = sanitizeHTML(med.nombre);
            if (med.cantidad <= (med.stock_minimo || 5)) {
                alertas.push(`⚠️ Stock bajo: ${nombreSanitizado} (${med.cantidad} unidades)`);
            }
            if (med.fecha_caducidad && new Date(med.fecha_caducidad) < fechaActual) {
                alertas.push(`❌ CADUCADO: ${nombreSanitizado}`);
            }
        });
        
        const contenedor = document.getElementById("contenidoAlertas");
        if (contenedor) {
            contenedor.innerHTML = alertas.length ? 
                alertas.map(a => `<div style="background:#fff3cd;padding:12px;margin:5px;border-radius:5px;">${sanitizeHTML(a)}</div>`).join('') : 
                '<div style="background:#d4edda;padding:15px;border-radius:5px;">✅ Todo en orden</div>';
        }
    } catch (error) { 
        console.error(error); 
    }
}

async function verMedicamentos() {
    const puedeEliminar = usuarioActual.rol === 'Administrador';
    try {
        const res = await fetchAuth(API + "/medicamentos");
        const data = await res.json();
        const tabla = document.getElementById("listaMedicamentos");
        if (!tabla) return;
        tabla.innerHTML = "";
        
        data.forEach(med => {
            let fechaMostrar = med.fecha_caducidad ? new Date(med.fecha_caducidad).toLocaleDateString('es-ES') : 'No registrada';
            const botonEliminar = puedeEliminar ? `<button onclick="eliminarPorId(${med.id})" style="background:#f44336;color:white;padding:5px 10px;border-radius:3px;border:none;cursor:pointer;">🗑️ Eliminar</button>` : '';
            const fila = document.createElement("tr");
            fila.innerHTML = `
                <td>${sanitizeHTML(med.id.toString())}</td>
                <td>${sanitizeHTML(med.nombre)}</td>
                <td>${sanitizeHTML(med.tipo)}</td>
                <td>$${parseFloat(med.precio).toFixed(2)}</td>
                <td><strong>${med.cantidad}</strong></td>
                <td>${med.stock_minimo || 5}</td>
                <td>${sanitizeHTML(fechaMostrar)}</td>
                <td>
                    <button onclick="cargarParaEditar(${med.id})" style="background:#4CAF50;color:white;padding:5px 10px;border-radius:3px;border:none;cursor:pointer;margin-right:5px;">✏️ Editar</button>
                    ${botonEliminar}
                  </td>
            `;
            tabla.appendChild(fila);
        });
        document.getElementById("contenedorInventario").style.display = "block";
        await verificarAlertas();
    } catch (error) { 
        console.error(error); 
        alert("❌ Error al cargar inventario"); 
    }
}

async function agregarMedicamento() {
    const nombre = validarInput(document.getElementById("nombre").value);
    const tipo = validarInput(document.getElementById("tipo").value);
    const precio = validarInput(document.getElementById("precio").value, 'number');
    const cantidad = validarInput(document.getElementById("cantidad").value, 'number');
    const stock_minimo = validarInput(document.getElementById("stockMinimo").value, 'number') || 5;
    const fecha_caducidad = document.getElementById("fechaCaducidad").value;
    
    if (!nombre || !tipo || !precio || !cantidad) { 
        alert("Complete todos los campos"); 
        return; 
    }
    
    try {
        const res = await fetchAuth(API + "/medicamentos", { 
            method: "POST", 
            body: JSON.stringify({ 
                nombre, 
                tipo, 
                precio: parseFloat(precio), 
                cantidad: parseInt(cantidad), 
                stock_minimo: parseInt(stock_minimo), 
                fecha_caducidad: fecha_caducidad || null 
            }) 
        });
        
        if (res.ok) { 
            alert("✅ Medicamento agregado"); 
            await verMedicamentos(); 
            await verificarAlertas(); 
            limpiarAgregar(); 
        } else { 
            const err = await res.json(); 
            alert("❌ Error: " + (err.error || "No se pudo agregar")); 
        }
    } catch (error) { 
        alert("❌ Error al agregar"); 
    }
}

async function editarMedicamento() {
    const id = validarInput(document.getElementById("idEditar").value, 'number');
    const nombre = validarInput(document.getElementById("nombreEditar").value);
    const tipo = validarInput(document.getElementById("tipoEditar").value);
    const precio = validarInput(document.getElementById("precioEditar").value, 'number');
    const cantidad = validarInput(document.getElementById("cantidadEditar").value, 'number');
    const stock_minimo = validarInput(document.getElementById("stockMinimoEditar")?.value, 'number') || 5;
    const fecha_caducidad = document.getElementById("fechaCaducidadEditar")?.value;
    
    if (!id || !nombre || !tipo || !precio || !cantidad) { 
        alert("Complete todos los campos"); 
        return; 
    }
    
    try {
        const res = await fetchAuth(API + "/medicamentos/" + id, { 
            method: "PUT", 
            body: JSON.stringify({ 
                nombre, 
                tipo, 
                precio: parseFloat(precio), 
                cantidad: parseInt(cantidad), 
                stock_minimo: parseInt(stock_minimo), 
                fecha_caducidad: fecha_caducidad || null 
            }) 
        });
        
        if (res.ok) { 
            alert("✅ Medicamento actualizado"); 
            await verMedicamentos(); 
            await verificarAlertas(); 
            limpiarEditar(); 
        } else { 
            const err = await res.json(); 
            alert("❌ Error: " + (err.error || "No se pudo actualizar")); 
        }
    } catch (error) { 
        alert("❌ Error al actualizar"); 
    }
}

async function eliminarPorId(id) {
    if (usuarioActual.rol !== 'Administrador') {
        alert("No tienes permiso para eliminar medicamentos");
        return;
    }
    
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    if (confirm(`¿Eliminar medicamento ID ${idValidado}?`)) {
        const res = await fetchAuth(API + "/medicamentos/" + idValidado, { method: "DELETE" });
        if (res.ok) { 
            alert("✅ Eliminado"); 
            await verMedicamentos(); 
            await verificarAlertas(); 
        } else { 
            alert("❌ Error al eliminar"); 
        }
    }
}

async function cargarParaEditar(id) {
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    const res = await fetchAuth(API + "/medicamentos/" + idValidado);
    const med = await res.json();
    
    if (med && med.id) {
        document.getElementById("idEditar").value = med.id;
        document.getElementById("nombreEditar").value = sanitizeHTML(med.nombre);
        document.getElementById("tipoEditar").value = sanitizeHTML(med.tipo);
        document.getElementById("precioEditar").value = med.precio;
        document.getElementById("cantidadEditar").value = med.cantidad;
        if (document.getElementById("stockMinimoEditar")) {
            document.getElementById("stockMinimoEditar").value = med.stock_minimo || 5;
        }
        if (document.getElementById("fechaCaducidadEditar") && med.fecha_caducidad) { 
            const fecha = new Date(med.fecha_caducidad); 
            document.getElementById("fechaCaducidadEditar").value = `${fecha.getFullYear()}-${String(fecha.getMonth()+1).padStart(2,'0')}-${String(fecha.getDate()).padStart(2,'0')}`; 
        }
        alert(`✅ Datos cargados para editar ID ${idValidado}`);
    }
}

async function buscarPorNombre() {
    const nombre = validarInput(document.getElementById("buscarNombre").value);
    if (!nombre) { 
        alert("Ingrese un nombre"); 
        return; 
    }
    
    const resultadoDiv = document.getElementById("resultado_busqueda_nombre");
    resultadoDiv.innerHTML = '<div>⏳ Buscando...</div>';
    
    try {
        const res = await fetchAuth(API + "/medicamentos");
        const todos = await res.json();
        const filtrados = todos.filter(m => m.nombre.toLowerCase().includes(nombre.toLowerCase()));
        
        if (filtrados.length === 0) { 
            resultadoDiv.innerHTML = `<div>❌ No se encontraron resultados para "${sanitizeHTML(nombre)}"</div>`; 
            return; 
        }
        
        let html = `<table style="width:100%;border-collapse:collapse;"><tr style="background:#4CAF50;color:white"><th>ID</th><th>Nombre</th><th>Precio</th><th>Stock</th><th>Acción</th></tr>`;
        filtrados.forEach(m => {
            html += `<tr>
                <td>${sanitizeHTML(m.id.toString())}</td>
                <td>${sanitizeHTML(m.nombre)}</td>
                <td>$${m.precio}</td>
                <td>${m.cantidad}</td>
                <td><button onclick="verDetalleMedicamento(${m.id})">Ver</button></td>
            </tr>`;
        });
        resultadoDiv.innerHTML = html + `</table>`;
    } catch (error) { 
        resultadoDiv.innerHTML = '<div>❌ Error</div>'; 
    }
}

async function verDetalleMedicamento(id) {
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    const res = await fetchAuth(API + "/medicamentos/" + idValidado);
    const med = await res.json();
    const resultado = document.getElementById("resultado_busqueda_nombre");
    const puedeEliminar = usuarioActual.rol === 'Administrador';
    
    if (med && med.id) {
        resultado.innerHTML = `<div style="background:#e8f5e8;padding:20px;border-radius:8px;">
            <h3>✅ Detalle del medicamento</h3>
            <p><strong>ID:</strong> ${sanitizeHTML(med.id.toString())}</p>
            <p><strong>Nombre:</strong> ${sanitizeHTML(med.nombre)}</p>
            <p><strong>Tipo:</strong> ${sanitizeHTML(med.tipo)}</p>
            <p><strong>Precio:</strong> $${med.precio}</p>
            <p><strong>Stock:</strong> ${med.cantidad}</p>
            <p><strong>Stock Mínimo:</strong> ${med.stock_minimo || 5}</p>
            <p><strong>Caducidad:</strong> ${med.fecha_caducidad ? new Date(med.fecha_caducidad).toLocaleDateString() : 'No registrada'}</p>
            <button onclick="cargarParaEditar(${med.id})" style="padding:8px 15px;margin-right:5px;">✏️ Editar</button>
            ${puedeEliminar ? `<button onclick="eliminarPorId(${med.id})" style="background:#f44336;padding:8px 15px;color:white;">🗑️ Eliminar</button>` : ''}
            <button onclick="cerrarDetalle()">Cerrar</button>
        </div>`;
    }
}

function cerrarDetalle() { 
    document.getElementById("resultado_busqueda_nombre").innerHTML = ""; 
}

function limpiarBusquedaNombre() { 
    document.getElementById("buscarNombre").value = ""; 
    document.getElementById("resultado_busqueda_nombre").innerHTML = ""; 
}

async function buscarMedicamento() {
    const id = validarInput(document.getElementById("buscarId").value, 'number');
    if (!id) { 
        alert("Ingrese un ID"); 
        return; 
    }
    
    try {
        const res = await fetchAuth(API + "/medicamentos/" + id);
        const med = await res.json();
        const resultado = document.getElementById("resultado_busqueda");
        
        if (!med || !med.id) { 
            resultado.innerHTML = `<div>❌ No encontrado ID ${sanitizeHTML(id.toString())}</div>`; 
            return; 
        }
        
        resultado.innerHTML = `<div><strong>✅ Medicamento encontrado:</strong><br>ID: ${sanitizeHTML(med.id.toString())}<br>Nombre: ${sanitizeHTML(med.nombre)}<br>Precio: $${med.precio}<br>Stock: ${med.cantidad}</div>`;
    } catch (error) { 
        document.getElementById("resultado_busqueda").innerHTML = '<div>❌ Error</div>'; 
    }
}

function limpiarBusqueda() { 
    document.getElementById("buscarId").value = ""; 
    document.getElementById("resultado_busqueda").innerHTML = ""; 
}

async function verVentas() {
    const res = await fetchAuth(API + "/ventas");
    const data = await res.json();
    const lista = document.getElementById("listaVentas");
    if (!lista) return;
    lista.innerHTML = "";
    
    data.forEach(v => { 
        const fila = document.createElement("tr"); 
        fila.innerHTML = `<td>${sanitizeHTML(v.id.toString())}</td>
            <td>${sanitizeHTML(v.medicamento_id.toString())}</td>
            <td>${sanitizeHTML(v.medicamento_nombre || 'Desconocido')}</td>
            <td>${v.cantidad}</td>
            <td>$${parseFloat(v.precio).toFixed(2)}</td>
            <td>$${(v.cantidad * v.precio).toFixed(2)}</td>
            <td>${new Date(v.fecha).toLocaleString()}</td>`;
        lista.appendChild(fila); 
    });
    document.getElementById("contenedorVentas").style.display = "block";
}

function ocultarVentas() { 
    document.getElementById("contenedorVentas").style.display = "none"; 
}

async function cargarMedicamentosParaVenta() {
    try {
        const res = await fetchAuth(API + "/medicamentos");
        const medicamentos = await res.json();
        const datalist = document.getElementById("listaMedicamentosVenta");
        if (datalist) { 
            datalist.innerHTML = ''; 
            medicamentos.forEach(med => { 
                const option = document.createElement("option"); 
                option.value = sanitizeHTML(med.nombre); 
                datalist.appendChild(option); 
            }); 
        }
    } catch (error) { 
        console.error(error); 
    }
}

async function seleccionarMedicamentoPorNombre() {
    const nombreMedicamento = validarInput(document.getElementById("medVentaNombre").value);
    if (!nombreMedicamento) { 
        document.getElementById("medVentaId").value = ''; 
        document.getElementById("precioVenta").value = ''; 
        document.getElementById("stockActual").innerHTML = ''; 
        return; 
    }
    
    try {
        const res = await fetchAuth(API + "/medicamentos");
        const medicamentos = await res.json();
        const medicamento = medicamentos.find(m => m.nombre.toLowerCase() === nombreMedicamento.toLowerCase());
        
        if (medicamento) { 
            document.getElementById("medVentaId").value = medicamento.id; 
            document.getElementById("precioVenta").value = medicamento.precio; 
            document.getElementById("stockActual").innerHTML = `<span style="color: green;">✅ Stock disponible: ${medicamento.cantidad} unidades</span>`; 
        } else { 
            document.getElementById("medVentaId").value = ''; 
            document.getElementById("precioVenta").value = ''; 
            document.getElementById("stockActual").innerHTML = '<span style="color: red;">❌ Medicamento no encontrado</span>'; 
        }
    } catch (error) { 
        console.error(error); 
    }
}

async function registrarVenta() {
    const medicamentoId = validarInput(document.getElementById("medVentaId").value, 'number');
    const cantidad = validarInput(document.getElementById("cantVenta").value, 'number');
    const precio = validarInput(document.getElementById("precioVenta").value, 'number');
    
    if (!medicamentoId || !cantidad || !precio) { 
        alert("Complete todos los campos o seleccione un medicamento válido"); 
        return; 
    }
    
    try {
        const res = await fetchAuth(API + "/ventas", { 
            method: "POST", 
            body: JSON.stringify({ 
                medicamento: parseInt(medicamentoId), 
                cantidad: parseInt(cantidad), 
                precio: parseFloat(precio) 
            }) 
        });
        const data = await res.json();
        
        if (res.ok) { 
            alert(`✅ Venta registrada\nStock: ${data.stock_anterior} → ${data.stock_nuevo}`); 
            await verVentas(); 
            await verMedicamentos(); 
            limpiarVenta(); 
            cargarMedicamentosParaVenta(); 
        } else { 
            alert("❌ Error: " + (data.error || "No se pudo registrar")); 
        }
    } catch (error) { 
        alert("❌ Error al registrar venta"); 
    }
}

function limpiarVenta() { 
    document.getElementById("medVentaNombre").value = ''; 
    document.getElementById("medVentaId").value = ''; 
    document.getElementById("cantVenta").value = ''; 
    document.getElementById("precioVenta").value = ''; 
    document.getElementById("stockActual").innerHTML = ''; 
}

async function verClientes() {
    try {
        const res = await fetchAuth(API + "/clientes");
        const data = await res.json();
        const tabla = document.getElementById("listaClientes");
        if (!tabla) return;
        tabla.innerHTML = "";
        
        if (data.length === 0) {
            tabla.innerHTML = '<tr><td colspan="8" style="text-align:center;">No hay clientes registrados</td></tr>';
        } else {
            data.forEach(c => { 
                const fila = document.createElement("tr"); 
                fila.innerHTML = `
                    <td>${sanitizeHTML(c.id.toString())}</td>
                    <td><input type="text" id="cliente_nombre_${c.id}" value="${sanitizeHTML(c.nombre || '')}" style="width:100%;"></td>
                    <td><input type="text" id="cliente_apellidoP_${c.id}" value="${sanitizeHTML(c.apellido_paterno || '')}" style="width:100%;"></td>
                    <td><input type="text" id="cliente_apellidoM_${c.id}" value="${sanitizeHTML(c.apellido_materno || '')}" style="width:100%;"></td>
                    <td><input type="text" id="cliente_telefono_${c.id}" value="${sanitizeHTML(c.telefono || '')}" style="width:100%;"></td>
                    <td><input type="email" id="cliente_email_${c.id}" value="${sanitizeHTML(c.email || '')}" style="width:100%;"></td>
                    <td><input type="text" id="cliente_direccion_${c.id}" value="${sanitizeHTML(c.direccion || '')}" style="width:100%;"></td>
                    <td>
                        <button onclick="guardarCliente(${c.id})" style="background:#4CAF50;color:white;padding:5px 10px;border-radius:3px;border:none;cursor:pointer;margin-right:5px;">💾 Guardar</button>
                        <button onclick="eliminarCliente(${c.id})" style="background:#f44336;color:white;padding:5px 10px;border-radius:3px;border:none;cursor:pointer;">🗑️ Eliminar</button>
                     </td>
                `;
                tabla.appendChild(fila); 
            });
        }
        document.getElementById("contenedorClientes").style.display = "block";
    } catch (error) {
        console.error("Error al cargar clientes:", error);
        alert("❌ Error al cargar clientes");
    }
}

async function eliminarCliente(id) {
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    if (usuarioActual.rol !== 'Administrador' && usuarioActual.rol !== 'Farmacéutico') {
        alert("No tienes permiso para eliminar clientes");
        return;
    }
    
    if (confirm(`¿Eliminar cliente ID ${idValidado}?`)) {
        try {
            const res = await fetchAuth(API + "/clientes/" + idValidado, { method: "DELETE" });
            if (res.ok) { 
                alert("✅ Cliente eliminado correctamente"); 
                await verClientes(); 
            } else {
                const error = await res.json();
                alert("❌ Error: " + (error.error || "No se pudo eliminar"));
            }
        } catch (error) {
            console.error("Error al eliminar cliente:", error);
            alert("❌ Error al eliminar cliente");
        }
    }
}

async function guardarCliente(id) {
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    try {
        const data = {
            nombre: validarInput(document.getElementById(`cliente_nombre_${idValidado}`).value),
            apellido_paterno: validarInput(document.getElementById(`cliente_apellidoP_${idValidado}`).value),
            apellido_materno: validarInput(document.getElementById(`cliente_apellidoM_${idValidado}`).value),
            telefono: validarInput(document.getElementById(`cliente_telefono_${idValidado}`).value),
            email: validarInput(document.getElementById(`cliente_email_${idValidado}`).value, 'email'),
            direccion: validarInput(document.getElementById(`cliente_direccion_${idValidado}`).value)
        };
        
        const res = await fetchAuth(API + "/clientes/" + idValidado, { 
            method: "PUT", 
            body: JSON.stringify(data) 
        });
        
        if (res.ok) { 
            alert("✅ Cliente actualizado correctamente"); 
            await verClientes(); 
        } else {
            const error = await res.json();
            alert("❌ Error: " + (error.error || "No se pudo actualizar"));
        }
    } catch (error) {
        console.error("Error al guardar cliente:", error);
        alert("❌ Error al guardar cliente");
    }
}

function ocultarClientes() { 
    const contenedor = document.getElementById("contenedorClientes");
    if (contenedor) contenedor.style.display = "none"; 
}

async function agregarCliente() {
    const nombre = validarInput(document.getElementById("clienteNombre").value);
    const apellido_paterno = validarInput(document.getElementById("clienteApellidoPaterno").value);
    
    if (!nombre || !apellido_paterno) { 
        alert("Nombre y Apellido Paterno son obligatorios"); 
        return; 
    }
    
    try {
        const data = { 
            nombre, 
            apellido_paterno, 
            apellido_materno: validarInput(document.getElementById("clienteApellidoMaterno").value), 
            telefono: validarInput(document.getElementById("clienteTelefono").value), 
            email: validarInput(document.getElementById("clienteEmail").value, 'email'), 
            direccion: validarInput(document.getElementById("clienteDireccion").value) 
        };
        
        const res = await fetchAuth(API + "/clientes", { 
            method: "POST", 
            body: JSON.stringify(data) 
        });
        
        if (res.ok) { 
            alert("✅ Cliente agregado correctamente"); 
            await verClientes(); 
            limpiarCliente(); 
        } else {
            const error = await res.json();
            alert("❌ Error: " + (error.error || "No se pudo agregar"));
        }
    } catch (error) {
        console.error("Error al agregar cliente:", error);
        alert("❌ Error al agregar cliente");
    }
}

function limpiarCliente() { 
    ['clienteNombre', 'clienteApellidoPaterno', 'clienteApellidoMaterno', 'clienteTelefono', 'clienteEmail', 'clienteDireccion'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
}

async function verProveedores() {
    try {
        const res = await fetchAuth(API + "/proveedores");
        const data = await res.json();
        const tabla = document.getElementById("listaProveedores");
        if (!tabla) return;
        tabla.innerHTML = "";
        
        if (data.length === 0) {
            tabla.innerHTML = '<tr><td colspan="7" style="text-align:center;">No hay proveedores registrados</td></tr>';
        } else {
            data.forEach(p => { 
                const contacto = `${p.contacto_nombre || ''} ${p.contacto_apellido_paterno || ''}`.trim(); 
                const fila = document.createElement("tr"); 
                fila.innerHTML = `
                    <td>${sanitizeHTML(p.id.toString())}</td>
                    <td><input type="text" id="proveedor_empresa_${p.id}" value="${sanitizeHTML(p.nombre_empresa || '')}" style="width:100%;"></td>
                    <td><input type="text" id="proveedor_contacto_${p.id}" value="${sanitizeHTML(contacto)}" style="width:100%;"></td>
                    <td><input type="text" id="proveedor_telefono_${p.id}" value="${sanitizeHTML(p.telefono || '')}" style="width:100%;"></td>
                    <td><input type="email" id="proveedor_email_${p.id}" value="${sanitizeHTML(p.email || '')}" style="width:100%;"></td>
                    <td><input type="text" id="proveedor_direccion_${p.id}" value="${sanitizeHTML(p.direccion || '')}" style="width:100%;"></td>
                    <td>
                        <button onclick="guardarProveedor(${p.id})" style="background:#4CAF50;color:white;padding:5px 10px;border-radius:3px;border:none;cursor:pointer;margin-right:5px;">💾 Guardar</button>
                        <button onclick="eliminarProveedor(${p.id})" style="background:#f44336;color:white;padding:5px 10px;border-radius:3px;border:none;cursor:pointer;">🗑️ Eliminar</button>
                     </td>
                `;
                tabla.appendChild(fila); 
            });
        }
        document.getElementById("contenedorProveedores").style.display = "block";
    } catch (error) {
        console.error("Error al cargar proveedores:", error);
        alert("❌ Error al cargar proveedores");
    }
}

async function eliminarProveedor(id) {
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    if (usuarioActual.rol !== 'Administrador' && usuarioActual.rol !== 'Farmacéutico') {
        alert("No tienes permiso para eliminar proveedores");
        return;
    }
    
    if (confirm(`¿Eliminar proveedor ID ${idValidado}?`)) {
        try {
            const res = await fetchAuth(API + "/proveedores/" + idValidado, { method: "DELETE" });
            if (res.ok) { 
                alert("✅ Proveedor eliminado correctamente"); 
                await verProveedores(); 
            } else {
                const error = await res.json();
                alert("❌ Error: " + (error.error || "No se pudo eliminar"));
            }
        } catch (error) {
            console.error("Error al eliminar proveedor:", error);
            alert("❌ Error al eliminar proveedor");
        }
    }
}

async function guardarProveedor(id) {
    const idValidado = parseInt(id);
    if (isNaN(idValidado)) return;
    
    try {
        const contactoCompleto = validarInput(document.getElementById(`proveedor_contacto_${idValidado}`).value);
        const partes = contactoCompleto.split(' ');
        
        const data = { 
            nombre_empresa: validarInput(document.getElementById(`proveedor_empresa_${idValidado}`).value), 
            contacto_nombre: partes[0] || '', 
            contacto_apellido_paterno: partes[1] || '', 
            contacto_apellido_materno: '', 
            telefono: validarInput(document.getElementById(`proveedor_telefono_${idValidado}`).value), 
            email: validarInput(document.getElementById(`proveedor_email_${idValidado}`).value, 'email'), 
            direccion: validarInput(document.getElementById(`proveedor_direccion_${idValidado}`).value) 
        };
        
        const res = await fetchAuth(API + "/proveedores/" + idValidado, { 
            method: "PUT", 
            body: JSON.stringify(data) 
        });
        
        if (res.ok) { 
            alert("✅ Proveedor actualizado correctamente"); 
            await verProveedores(); 
        } else {
            const error = await res.json();
            alert("❌ Error: " + (error.error || "No se pudo actualizar"));
        }
    } catch (error) {
        console.error("Error al guardar proveedor:", error);
        alert("❌ Error al guardar proveedor");
    }
}

function ocultarProveedores() { 
    const contenedor = document.getElementById("contenedorProveedores");
    if (contenedor) contenedor.style.display = "none"; 
}

async function agregarProveedor() {
    const nombre_empresa = validarInput(document.getElementById("proveedorEmpresa").value);
    if (!nombre_empresa) { 
        alert("Nombre de la empresa es obligatorio"); 
        return; 
    }
    
    try {
        const data = { 
            nombre_empresa, 
            contacto_nombre: validarInput(document.getElementById("proveedorContactoNombre").value), 
            contacto_apellido_paterno: validarInput(document.getElementById("proveedorContactoApellidoPaterno").value), 
            contacto_apellido_materno: validarInput(document.getElementById("proveedorContactoApellidoMaterno").value), 
            telefono: validarInput(document.getElementById("proveedorTelefono").value), 
            email: validarInput(document.getElementById("proveedorEmail").value, 'email'), 
            direccion: validarInput(document.getElementById("proveedorDireccion").value) 
        };
        
        const res = await fetchAuth(API + "/proveedores", { 
            method: "POST", 
            body: JSON.stringify(data) 
        });
        
        if (res.ok) { 
            alert("✅ Proveedor agregado correctamente"); 
            await verProveedores(); 
            limpiarProveedor(); 
        } else {
            const error = await res.json();
            alert("❌ Error: " + (error.error || "No se pudo agregar"));
        }
    } catch (error) {
        console.error("Error al agregar proveedor:", error);
        alert("❌ Error al agregar proveedor");
    }
}

function limpiarProveedor() { 
    ['proveedorEmpresa', 'proveedorContactoNombre', 'proveedorContactoApellidoPaterno', 'proveedorContactoApellidoMaterno', 'proveedorTelefono', 'proveedorEmail', 'proveedorDireccion'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
}

function limpiarAgregar() { 
    ['nombre', 'tipo', 'precio', 'cantidad', 'stockMinimo', 'fechaCaducidad'].forEach(id => { 
        const el = document.getElementById(id); 
        if (el) el.value = ''; 
    }); 
    const stockMinimo = document.getElementById("stockMinimo");
    if (stockMinimo) stockMinimo.value = "5"; 
}

function limpiarEditar() { 
    ['idEditar', 'nombreEditar', 'tipoEditar', 'precioEditar', 'cantidadEditar', 'stockMinimoEditar', 'fechaCaducidadEditar'].forEach(id => { 
        const el = document.getElementById(id); 
        if (el) el.value = ''; 
    }); 
    const stockMinimoEditar = document.getElementById("stockMinimoEditar");
    if (stockMinimoEditar) stockMinimoEditar.value = "5"; 
}

function ocultarInventario() { 
    const contenedor = document.getElementById("contenedorInventario");
    if (contenedor) contenedor.style.display = "none"; 
}

document.addEventListener('DOMContentLoaded', () => {
    token = localStorage.getItem('token');
    usuarioActual = JSON.parse(localStorage.getItem('usuario') || '{}');
    if (!token) { 
        window.location.href = 'login.html'; 
        return; 
    }
    mostrarInfoUsuario();
    aplicarPermisosVisuales();
    verMedicamentos();
    verificarAlertas();
    cargarMedicamentosParaVenta();
});

setInterval(verificarAlertas, 300000);
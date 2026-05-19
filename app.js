// CONFIGURACIÓN CENTRALIZADA DE LA API
const BASE_URL = "https://api-dw4w.onrender.com/api/v1";
const DEVICE_ID = "TERM-NORTH-01";
const LOCATION_CONTEXT = "Web Portal";

// ESTADO GLOBAL DE LA APLICACIÓN DE MANERA LOCAL
let currentUser = null;

// --- MANEJO DE ELEMENTOS DEL DOM ---
const views = {
    login: document.getElementById('view-login'),
    employee: document.getElementById('view-employee'),
    supervisor: document.getElementById('view-supervisor')
};

const components = {
    alert: document.getElementById('alert-container'),
    userBadge: document.getElementById('user-badge'),
    badgeInfo: document.getElementById('badge-info'),
    metricActiveCount: document.getElementById('metric-active-count'),
    tableActiveBody: document.querySelector('#table-active-staff tbody'),
    tableAllBody: document.querySelector('#table-all-staff tbody')
};

// --- SISTEMA GLOBAL DE CONTROL DE ERRERES Y ALERTAS VISUALES ---
function showAlert(message, type = 'success') {
    components.alert.textContent = message;
    components.alert.className = `alert alert-${type}`;
    
    // Auto-ocultar alertas tras 6 segundos de lectura
    setTimeout(() => {
        components.alert.className = 'alert hidden';
    }, 6000);
}

// --- CONTROLADOR DE FLUJO DE SESIONES (SEGURIDAD BÁSICA) ---
function switchView(targetView) {
    // Ocultar todas las vistas de forma iterativa
    Object.values(views).forEach(view => view.classList.add('hidden'));
    // Activar vista objetivo
    views[targetView].classList.remove('hidden');
}

// Inicializar flujo de autenticación por ID
document.getElementById('form-login').addEventListener('submit', async () => {
    const userId = document.getElementById('login-id').value.trim();
    if (!userId) return showAlert('Por favor, ingrese un ID válido.', 'danger');

    try {
        // Consultamos el catálogo de staff para emular el login y verificar el rol
        const response = await fetch(`${BASE_URL}/staff`);
        if (!response.ok) throw new Error('Error al conectar con el servidor.');
        
        const data = await response.json();
        // Buscamos si el ID ingresado existe en el backend
        const userFound = data.staff.find(u => u.id === userId);

        if (!userFound) {
            return showAlert('Acceso denegado: Usuario no encontrado.', 'danger');
        }
        if (userFound.status === 'DELETED') {
            return showAlert('Acceso denegado: El usuario se encuentra dado de baja.', 'danger');
        }

        // Configurar credenciales de sesión activa
        currentUser = userFound;
        components.badgeInfo.textContent = `${currentUser.name} (${currentUser.role})`;
        components.userBadge.classList.remove('hidden');

        // Redirección adaptativa por Roles
        if (currentUser.role === 'Supervisor') {
            switchView('supervisor');
            loadSupervisorData();
        } else {
            switchView('employee');
        }
        showAlert(`Bienvenido, ${currentUser.name}. Sesión iniciada con éxito.`);

    } catch (error) {
        showAlert(error.message, 'danger');
    }
});

// Cierre de sesión y limpieza de estados
document.getElementById('btn-logout').addEventListener('click', () => {
    currentUser = null;
    document.getElementById('login-id').value = '';
    components.userBadge.classList.add('hidden');
    switchView('login');
    showAlert('Sesión cerrada correctamente.');
});


// --- FLUJO OPERATIVO: PANEL EMPLOYEE (REGISTROS DE TIEMPO) ---
async function sendAttendanceCheck(action) {
    const payload = {
        user_id: currentUser.id,
        action: action,
        device_id: DEVICE_ID,
        location_context: LOCATION_CONTEXT
    };

    try {
        const response = await fetch(`${BASE_URL}/attendance/check`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (!response.ok) {
            // Captura errores semánticos personalizados desde FastAPI (400, 403, 404)
            throw new Error(result.detail || 'Error al procesar el marcaje.');
        }

        showAlert(result.message, 'success');
    } catch (error) {
        showAlert(error.message, 'danger');
    }
}

document.getElementById('btn-clock-in').addEventListener('click', () => sendAttendanceCheck('CLOCK_IN'));
document.getElementById('btn-clock-out').addEventListener('click', () => sendAttendanceCheck('CLOCK_OUT'));


// --- FLUJO ADMINISTRATIVO: PANEL SUPERVISOR ---
function loadSupervisorData() {
    renderActiveStaff();
    renderAllStaff();
}

// 1. Carga del Dashboard en Tiempo Real
async function renderActiveStaff() {
    try {
        const response = await fetch(`${BASE_URL}/staff/active`);
        if (!response.ok) throw new Error('Error al actualizar dashboard activo.');
        const data = await response.json();

        components.metricActiveCount.textContent = data.active_count;
        components.tableActiveBody.innerHTML = '';

        data.results.forEach(user => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td><strong>${user.user_id}</strong></td>
                <td>${user.name}</td>
                <td>${user.clock_in}</td>
            `;
            components.tableActiveBody.appendChild(row);
        });
    } catch (error) {
        console.error(error.message);
    }
}

// 2. Carga y renderizado del catálogo completo de personal
async function renderAllStaff() {
    try {
        const response = await fetch(`${BASE_URL}/staff`);
        if (!response.ok) throw new Error('Error al obtener catálogo de personal.');
        const data = await response.json();

        components.tableAllBody.innerHTML = '';

        data.staff.forEach(user => {
            const row = document.createElement('tr');
            // Ocultar botones de acción si el usuario ya está eliminado lógicamente
            const actionButtons = user.status === 'DELETED' 
                ? '<em>Baja lógica registrada</em>' 
                : `<button class="btn-secondary btn-small" onclick="enableEditMode('${user.id}', '${user.name}', '${user.role}')">Editar</button>
                   <button class="btn-danger btn-small" onclick="terminateStaff('${user.id}')">Dar de Baja</button>`;

            row.innerHTML = `
                <td>${user.id}</td>
                <td>${user.name}</td>
                <td><span class="subtitle">${user.role}</span></td>
                <td><span style="color: ${user.status === 'ACTIVE' ? 'var(--success)' : 'var(--text-muted)'}">${user.status}</span></td>
                <td>${actionButtons}</td>
            `;
            components.tableAllBody.appendChild(row);
        });
    } catch (error) {
        showAlert(error.message, 'danger');
    }
}

// 3. Crear o Modificar registros de colaboradores (POST / PUT)
document.getElementById('form-staff').addEventListener('submit', async () => {
    const id = document.getElementById('staff-id').value.trim();
    const name = document.getElementById('staff-name').value.trim();
    const role = document.getElementById('staff-role').value;
    const isEditMode = document.getElementById('staff-edit-mode').value === 'true';

    if (!id || !name) return showAlert('Complete todos los campos del formulario.', 'danger');

    try {
        let response;
        if (isEditMode) {
            // Caso PUT: Modificación de un registro existente
            response = await fetch(`${BASE_URL}/staff/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, role })
            });
        } else {
            // Caso POST: Inserción de un nuevo registro técnico
            response = await fetch(`${BASE_URL}/staff`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, name, role })
            });
        }

        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || 'Error al guardar los datos del colaborador.');

        showAlert(result.message);
        clearStaffForm();
        loadSupervisorData(); // Refrescar tablas

    } catch (error) {
        showAlert(error.message, 'danger');
    }
});

// Preparar formulario para modo edición (PUT)
window.enableEditMode = function(id, name, role) {
    document.getElementById('form-staff-title').textContent = "Modificar Colaborador";
    document.getElementById('staff-id').value = id;
    document.getElementById('staff-id').disabled = true; // Bloquear ID nativo
    document.getElementById('staff-name').value = name;
    document.getElementById('staff-role').value = role;
    document.getElementById('staff-edit-mode').value = 'true';
    document.getElementById('btn-cancel-edit').classList.remove('hidden');
};

// Cancelar edición y limpiar formulario
function clearStaffForm() {
    document.getElementById('form-staff-title').textContent = "Agregar Nuevo Colaborador";
    document.getElementById('staff-id').value = '';
    document.getElementById('staff-id').disabled = false;
    document.getElementById('staff-name').value = '';
    document.getElementById('staff-role').value = 'Employee';
    document.getElementById('staff-edit-mode').value = 'false';
    document.getElementById('btn-cancel-edit').classList.add('hidden');
}
document.getElementById('btn-cancel-edit').addEventListener('click', clearStaffForm);

// 4. Baja lógica de personal (DELETE)
window.terminateStaff = async function(id) {
    if (!confirm(`¿Está seguro de que desea dar de baja al colaborador con ID ${id}? Esta acción bloqueará futuros registros de asistencia.`)) return;

    try {
        const response = await fetch(`${BASE_URL}/staff/${id}`, { method: 'DELETE' });
        const result = await response.json();

        if (!response.ok) throw new Error(result.detail || 'Error al dar de baja al usuario.');

        showAlert(result.message);
        loadSupervisorData(); // Refrescar catálogos
    } catch (error) {
        showAlert(error.message, 'danger');
    }
};
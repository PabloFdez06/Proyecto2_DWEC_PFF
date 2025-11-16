let db;
let currentEditId = null;
let currentDeleteId = null;

// Validaciones con regex
const validations = {
    name: {
        regex: /^[a-záéíóúñ\s]{3,}$/i,
        message: 'El nombre debe tener al menos 3 caracteres'
    },
    email: {
        regex: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i,
        message: 'Email inválido'
    },
    phone: {
        regex: /^\d{7,15}$/,
        message: 'Teléfono inválido (solo números, 7-15 dígitos)'
    }
};

// Abrir base de datos IndexedDB
const request = indexedDB.open("CRM_Database", 1);

request.onerror = function(event) {
    console.error("Error abriendo IndexedDB", event);
};

request.onsuccess = function(event) {
    db = event.target.result;
    fetchClients();
};

request.onupgradeneeded = function(event) {
    db = event.target.result;
    if(!db.objectStoreNames.contains('clients')) {
        const objectStore = db.createObjectStore('clients', { keyPath: 'id', autoIncrement: true });
        objectStore.createIndex('name', 'name', { unique: false });
        objectStore.createIndex('email', 'email', { unique: false });
        objectStore.createIndex('phone', 'phone', { unique: false });
    }
};

// Validar campos individuales
function validateField(fieldName, value) {
    if (!validations[fieldName]) return true;
    return validations[fieldName].regex.test(value);
}

// Mostrar/Ocultar error
function showError(fieldName, show = true) {
    const errorElement = document.getElementById(`error-${fieldName}`);
    if (errorElement) {
        errorElement.classList.toggle('show', show);
    }
}

// Validaciones onblur en el formulario principal
const form = document.getElementById('client-form');
const inputs = form.querySelectorAll('input[required]');
const addBtn = document.getElementById('add-btn');

inputs.forEach(input => {
    input.addEventListener('blur', function() {
        const value = this.value.trim();
        const fieldName = this.name;

        if (value === '') {
            this.classList.remove('valid', 'invalid');
            showError(fieldName, false);
            return;
        }

        if (validateField(fieldName, value)) {
            this.classList.add('valid');
            this.classList.remove('invalid');
            showError(fieldName, false);
        } else {
            this.classList.add('invalid');
            this.classList.remove('valid');
            showError(fieldName, true);
        }

        checkFormValidity();
    });

    input.addEventListener('input', function() {
        checkFormValidity();
    });
});

// Verificar validez del formulario
function checkFormValidity() {
    const allValid = Array.from(inputs).every(input => {
        const value = input.value.trim();
        if (value === '') return false;
        return validateField(input.name, value);
    });

    addBtn.disabled = !allValid;
}

// Agregar cliente
form.addEventListener('submit', e => {
    e.preventDefault();

    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const company = document.getElementById('company').value.trim();

    const client = { name, email, phone, company, dateCreated: new Date() };

    const transaction = db.transaction(['clients'], 'readwrite');
    const objectStore = transaction.objectStore('clients');
    const request = objectStore.add(client);

    request.onsuccess = function() {
        form.reset();
        inputs.forEach(input => input.classList.remove('valid', 'invalid'));
        checkFormValidity();
        showSuccessMessage();
        fetchClients();
    };

    request.onerror = function() {
        console.error("Error agregando cliente");
    };
});

// Mostrar mensaje de éxito
function showSuccessMessage() {
    const message = document.getElementById('success-message');
    message.classList.add('show');
    setTimeout(() => {
        message.classList.remove('show');
    }, 3000);
}

// Cargar y mostrar clientes
function fetchClients() {
    const transaction = db.transaction(['clients'], 'readonly');
    const objectStore = transaction.objectStore('clients');
    const request = objectStore.getAll();

    request.onsuccess = function() {
        const clients = request.result;
        const container = document.getElementById('clients-container');

        if (clients.length === 0) {
            container.innerHTML = '<div class="empty-message">No hay clientes registrados aún</div>';
            return;
        }

        let html = `
            <table>
                <thead>
                    <tr>
                        <th>Nombre</th>
                        <th>Email</th>
                        <th>Teléfono</th>
                        <th>Empresa</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody>
        `;

        clients.forEach(client => {
            html += `
                <tr>
                    <td>${escapeHtml(client.name)}</td>
                    <td>${escapeHtml(client.email)}</td>
                    <td>${escapeHtml(client.phone)}</td>
                    <td>${escapeHtml(client.company || '-')}</td>
                    <td>
                        <div class="action-buttons">
                            <button class="action-btn edit-btn" onclick="openEditModal(${client.id})">Editar</button>
                            <button class="action-btn delete-btn" onclick="openDeleteModal(${client.id})">Eliminar</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        html += `
                </tbody>
            </table>
        `;

        container.innerHTML = html;
    };
}

// Escapar HTML para evitar XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Abrir modal de edición
window.openEditModal = function(id) {
    const transaction = db.transaction(['clients'], 'readonly');
    const objectStore = transaction.objectStore('clients');
    const request = objectStore.get(id);

    request.onsuccess = function() {
        const client = request.result;
        if (client) {
            currentEditId = id;
            document.getElementById('edit-name').value = client.name;
            document.getElementById('edit-email').value = client.email;
            document.getElementById('edit-phone').value = client.phone;
            document.getElementById('company').value = client.company || '';
            document.getElementById('editModal').classList.add('show');

            // Limpiar errores
            document.querySelectorAll('#editModal .error-message').forEach(el => el.classList.remove('show'));
            document.querySelectorAll('#editModal input').forEach(el => el.classList.remove('valid', 'invalid'));
        }
    };
};

// Validaciones en modal de edición
const editForm = document.getElementById('edit-form');
const editInputs = editForm.querySelectorAll('input[required]');

editInputs.forEach(input => {
    input.addEventListener('blur', function() {
        const value = this.value.trim();
        const fieldName = this.name.replace('edit-', '');

        if (value === '') {
            this.classList.remove('valid', 'invalid');
            return;
        }

        if (validateField(fieldName, value)) {
            this.classList.add('valid');
            this.classList.remove('invalid');
            document.getElementById(`error-edit-${fieldName}`).classList.remove('show');
        } else {
            this.classList.add('invalid');
            this.classList.remove('valid');
            document.getElementById(`error-edit-${fieldName}`).classList.add('show');
        }
    });
});

// Guardar cambios de edición
editForm.addEventListener('submit', e => {
    e.preventDefault();

    const updatedClient = {
        id: currentEditId,
        name: document.getElementById('edit-name').value.trim(),
        email: document.getElementById('edit-email').value.trim(),
        phone: document.getElementById('edit-phone').value.trim(),
        company: document.getElementById('edit-company').value.trim()
    };

    const transaction = db.transaction(['clients'], 'readwrite');
    const objectStore = transaction.objectStore('clients');
    const request = objectStore.put(updatedClient);

    request.onsuccess = function() {
        document.getElementById('editModal').classList.remove('show');
        fetchClients();
        showSuccessMessage();
    };
});

// Cancelar edición
document.getElementById('cancel-edit').addEventListener('click', function() {
    document.getElementById('editModal').classList.remove('show');
});

// Abrir modal de eliminación
window.openDeleteModal = function(id) {
    currentDeleteId = id;
    document.getElementById('deleteModal').classList.add('show');
};

// Confirmar eliminación
document.getElementById('confirm-delete').addEventListener('click', function() {
    if (currentDeleteId) {
        deleteClient(currentDeleteId);
        document.getElementById('deleteModal').classList.remove('show');
    }
});

// Cancelar eliminación
document.getElementById('cancel-delete').addEventListener('click', function() {
    document.getElementById('deleteModal').classList.remove('show');
});

// Función para eliminar cliente
function deleteClient(id) {
    const transaction = db.transaction(['clients'], 'readwrite');
    const objectStore = transaction.objectStore('clients');
    const request = objectStore.delete(id);

    request.onsuccess = function() {
        fetchClients();
        showSuccessMessage();
    };

    request.onerror = function() {
        console.error("Error eliminando cliente");
    };
}

// Cerrar modales al hacer click fuera
window.addEventListener('click', function(e) {
    const deleteModal = document.getElementById('deleteModal');
    const editModal = document.getElementById('editModal');

    if (e.target === deleteModal) {
        deleteModal.classList.remove('show');
    }
    if (e.target === editModal) {
        editModal.classList.remove('show');
    }
});
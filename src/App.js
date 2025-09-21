import React, { useState, useEffect, useCallback } from 'react';
import JSZip from 'jszip';
import { motion, AnimatePresence } from 'framer-motion';
import { saveAs } from 'file-saver';
import { Download, X, List, Grid } from 'lucide-react';
import './App.css';
import SelectionMenu from './components/Selection-menu';
import CoverSelectionModal from './components/CoverSelectionModal';

function App() {
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [uploadedBackups, setUploadedBackups] = useState([]);
  const [gapi, setGapi] = useState(null);
  const [tokenClient, setTokenClient] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [uploads, setUploads] = useState({}); // Objeto para manejar múltiples subidas
  const [deletingId, setDeletingId] = useState(null); // ID del backup que se está eliminando
  const [backupToDelete, setBackupToDelete] = useState(null); // Almacena el backup para el modal de confirmación
  const [showCoverModal, setShowCoverModal] = useState(false); // Solo para controlar la visibilidad
  const [showRestoreModal, setShowRestoreModal] = useState(null); // Para mostrar la ruta de restauración
  const [sortOrder, setSortOrder] = useState('recent'); // 'recent' o 'name'
  const [viewMode, setViewMode] = useState('list'); // 'list' o 'grid'

  const CLIENT_ID = '246982920406-sgd6csgiqjs80clivtqrku8rekr3lg95.apps.googleusercontent.com';
  const API_KEY = 'AIzaSyDxgTttFW4U9rn7j91e4RYo-GIyXZ99ulI';
  const DISCOVERY_DOC = 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest';
  const SCOPES = 'https://www.googleapis.com/auth/drive.file';

  const handleFolderSelect = (folderData) => {
    // Abre el modal de búsqueda de portadas en lugar de mostrar la barra directamente
    setSelectedFolder(folderData);
    setShowCoverModal(true);
  };

  const formatBytes = (bytes, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  const findOrCreateFolder = async (folderName, accessToken) => {
    if (!gapi) throw new Error("La API de Google no está lista.");

    // 1. Buscar la carpeta
    const response = await gapi.client.drive.files.list({
      q: `mimeType='application/vnd.google-apps.folder' and name='${folderName}' and trashed=false`,
      fields: 'files(id)',
      headers: { 'Authorization': `Bearer ${accessToken}` }
    });

    if (response.result.files.length > 0) {
      const folderId = response.result.files[0].id;
      console.log(`Carpeta '${folderName}' encontrada con ID:`, folderId);
      if (!folderId) throw new Error(`La carpeta '${folderName}' fue encontrada pero no tiene un ID válido.`);
      return folderId;
    } else {
      // 2. Si no existe, crearla
      console.log(`Carpeta '${folderName}' no encontrada, creándola...`);
      const folderMetadata = {
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      };
      const createResponse = await gapi.client.drive.files.create({
        resource: folderMetadata,
        fields: 'id',
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      const folderId = createResponse.result.id;
      console.log('Carpeta creada con ID:', folderId);
      if (!folderId) throw new Error(`Se intentó crear la carpeta '${folderName}' pero no se obtuvo un ID válido.`);
      return folderId;
    }
  };

  const handleLogoutClick = useCallback(() => {
    localStorage.removeItem('google_token');
    if (gapi) gapi.client.setToken(null); // Limpia el token de gapi
    setIsLoggedIn(false);
    setUploadedBackups([]); // Limpia la lista de backups de la UI
  }, [gapi]);

  const listBackupsFromDrive = useCallback(async (accessToken) => {
    if (!gapi) return;
    try {
      const folderId = await findOrCreateFolder('BUP', accessToken);
      const response = await gapi.client.drive.files.list({
        q: `'${folderId}' in parents and trashed=false`,
        fields: 'files(id, name, size, description, appProperties)' // Pedimos appProperties
      });

      const backups = response.result.files.map(file => ({
        name: file.name,
        size: parseInt(file.size, 10),
        driveId: file.id,
        isExiting: false,
        cover: file.appProperties ? file.appProperties.cover : null, // Leemos la portada desde las propiedades
        description: file.description || 'Ruta original no encontrada.' // Guardamos la descripción
      }));
      setUploadedBackups(backups);
    } catch (error) {
      console.error("Error al listar archivos de Drive:", error);
      // Si el token es inválido, cerramos sesión para que el usuario se vuelva a loguear
      if (error.result && error.result.error.code === 401) {
        handleLogoutClick();
      }
    }
  }, [gapi, handleLogoutClick]); // Depende de gapi y handleLogoutClick

  useEffect(() => {
    // Carga el script de la API de Google (gapi)
    const scriptGapi = document.createElement('script');
    scriptGapi.src = 'https://apis.google.com/js/api.js';
    scriptGapi.async = true;
    scriptGapi.defer = true;
    scriptGapi.onload = () => {
      window.gapi.load('client', async () => {
        await window.gapi.client.init({
          apiKey: API_KEY,
          discoveryDocs: [DISCOVERY_DOC],
        });
        setGapi(window.gapi);
      });
    };
    document.body.appendChild(scriptGapi);

    // Carga el script de Google Identity Services (GIS)
    const scriptGsi = document.createElement('script');
    scriptGsi.src = 'https://accounts.google.com/gsi/client';
    scriptGsi.async = true;
    scriptGsi.defer = true;
    scriptGsi.onload = () => {
      // Inicializa el cliente de token para obtener el token de acceso
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPES,
        callback: (tokenResponse) => {
          if (tokenResponse && tokenResponse.access_token) {
            localStorage.setItem('google_token', tokenResponse.access_token);
            setIsLoggedIn(true);
            // Una vez logueado, lista los archivos de Drive.
            listBackupsFromDrive(tokenResponse.access_token);
          }
        },
      });
      setTokenClient(client);
    };
    document.body.appendChild(scriptGsi);
  }, [listBackupsFromDrive]);

  const restoreSession = useCallback(async (token) => {
    if (gapi && token) {
      gapi.client.setToken({ access_token: token });
      setIsLoggedIn(true);
      await listBackupsFromDrive(token);
    }
  }, [gapi, listBackupsFromDrive]);

  useEffect(() => {
    // Al cargar, revisa si hay un token guardado para restaurar la sesión
    const storedToken = localStorage.getItem('google_token');
    if (storedToken && gapi) {
      restoreSession(storedToken);
    }
  }, [gapi, restoreSession]);

  const handleAuthClick = () => {
    if (tokenClient) tokenClient.requestAccessToken();
  };

  const handleUpload = async (gameName, coverImage, restorePath) => {
    if (!selectedFolder || !selectedFolder.files || !gapi) return;
    const uploadId = `upload-${Date.now()}`; // ID único para esta subida

    // Cierra el modal y comienza el proceso de subida
    setShowCoverModal(false);

    // Añade la nueva subida al principio de la lista de backups como un placeholder
    const tempBackup = {
      driveId: uploadId,
      name: `${gameName}.zip`,
      size: selectedFolder.size,
      cover: coverImage,
      isUploading: true,
    };
    setUploadedBackups(prev => [tempBackup, ...prev]);
    setSelectedFolder(null);

    try {
      const accessToken = localStorage.getItem('google_token');
      if (!accessToken) throw new Error("No hay token de acceso.");

      // 1. Comprimir la carpeta
      const zip = new JSZip();
      const rootFolder = zip.folder(gameName);
      Array.from(selectedFolder.files).forEach(file => {
        rootFolder.file(file.webkitRelativePath.substring(selectedFolder.name.length + 1), file);
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const fileName = `${gameName}.zip`;

      // 2. Encontrar o crear la carpeta "BUP"
      const folderId = await findOrCreateFolder('BUP', accessToken);

      // 3. Subir el archivo a la carpeta
      const metadata = {
        name: fileName, // Usamos el nombre del juego
        parents: [folderId],
        description: restorePath || 'No se especificó una ruta de restauración.', // Guardamos la ruta del usuario
        appProperties: {
          cover: coverImage
        }
      };
      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
      form.append('file', zipBlob);

      // Usamos XMLHttpRequest para poder monitorear el progreso de la subida
      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart');
      xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);

      // Listener para el progreso
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          setUploads(prev => ({ ...prev, [uploadId]: { progress } }));
        }
      };

      // Listener para cuando la subida termina (con éxito o error)
      xhr.onload = () => {
        if (xhr.status === 200) {
          const result = JSON.parse(xhr.response);
          console.log('Archivo subido a Google Drive:', result);
          // 4. Reemplaza el backup temporal con el backup final de Drive
          const newBackup = {
            name: fileName,
            size: zipBlob.size,
            cover: coverImage, // Añadimos la portada al estado local
            driveId: result.id, // El ID de Drive para identificarlo
            isExiting: false, // Estado para la animación de salida
            description: metadata.description // Añadimos la descripción al estado local
          };
          // Primero, eliminamos el placeholder de "subiendo..."
          setUploadedBackups(prev => prev.filter(b => b.driveId !== uploadId));

          // Después de un breve retraso, añadimos el backup completado para que aparezca con su animación.
          setTimeout(() => {
            // Lo añadimos al principio de la lista. Si hay un orden aplicado, se reordenará.
            setUploadedBackups(prev => [newBackup, ...prev]);
          }, 500); // 500ms es la duración de la animación de salida
        } else {
          console.error('Error al subir el archivo:', xhr.responseText);
          // Si falla, elimina el backup temporal de la lista
          setUploadedBackups(prev => prev.filter(b => b.driveId !== uploadId));
          // Si el token es inválido (error 401), cerramos sesión para que el usuario se vuelva a loguear.
          if (xhr.status === 401) {
            alert("Tu sesión de Google ha expirado. Por favor, vuelve a conectarte.");
            handleLogoutClick();
          } else {
            alert(`Error al subir el archivo: ${xhr.responseText}`);
          }
        }
        // Limpia la entrada de esta subida del estado de subidas
        setUploads(prev => {
          const newUploads = { ...prev };
          delete newUploads[uploadId];
          return newUploads;
        });
      };

      xhr.onerror = () => {
        console.error('Error de red durante la subida.');
        setUploadedBackups(prev => prev.filter(b => b.driveId !== uploadId));
        setUploads(prev => {
          const newUploads = { ...prev };
          delete newUploads[uploadId];
          return newUploads;
        });
      };

      xhr.send(form);

    } catch (error) {
      console.error("Error al subir:", error);
      setUploadedBackups(prev => prev.filter(b => b.driveId !== uploadId));
      alert(`Ha ocurrido un error inesperado: ${error.message}`);
    }
  };

  const downloadBackup = async (backup) => {
    const accessToken = localStorage.getItem('google_token');
    const { driveId, name, description } = backup;

    if (!accessToken) return;

    try {
      // Usamos fetch directamente para la descarga, ya que maneja mejor los blobs.
      const response = await fetch(`https://www.googleapis.com/drive/v3/files/${driveId}?alt=media`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error('La descarga falló.');

      const blob = await response.blob();
      saveAs(blob, name);
      setShowRestoreModal({ description }); // Muestra el modal con la ruta
    } catch (error) {
      console.error("Error al descargar el archivo:", error);
      alert("No se pudo descargar el archivo.");
    }
  };

  const handleDeleteRequest = (backup) => {
    // 1. Abre el modal de confirmación
    setBackupToDelete(backup);
  };

  const confirmDelete = async () => {
    if (!backupToDelete) return;

    const { driveId } = backupToDelete;
    setDeletingId(driveId); // Inicia el estado de "eliminando"
    setBackupToDelete(null); // Cierra el modal

    try {
      const accessToken = localStorage.getItem('google_token');
      if (!gapi || !accessToken) throw new Error("No autenticado.");

      // 2. Llamar a la API de Google Drive para eliminar el archivo
      await gapi.client.drive.files.delete({
        fileId: driveId
      });

      // 3. Iniciar la animación de salida
      setUploadedBackups(currentBackups =>
        currentBackups.map(b => b.driveId === driveId ? { ...b, isExiting: true } : b)
      );

      // 4. Esperar a que termine la animación (500ms) y luego eliminar del estado
      setTimeout(() => {
        setUploadedBackups(currentBackups =>
          currentBackups.filter(backup => backup.driveId !== driveId)
        );
        setDeletingId(null); // Termina el estado de "eliminando"
      }, 500);

    } catch (error) {
      console.error("Error al eliminar el archivo:", error);
      alert("No se pudo eliminar el archivo del backup.");
    } finally {
      setDeletingId(null); // Termina el estado de "eliminando"
    }
  };

  // Lógica de ordenación
  const sortedBackups = [...uploadedBackups].sort((a, b) => {
    if (a.isUploading && !b.isUploading) return -1; // Las subidas siempre primero
    if (!a.isUploading && b.isUploading) return 1;
    if (sortOrder === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (sortOrder === 'size') {
      return b.size - a.size; // Ordena de mayor a menor peso
    }
    return 0; // 'recent' es el orden por defecto (el que llega de la API/subida)
  });

  return (
    <div className="App">
      <SelectionMenu onFolderSelect={handleFolderSelect} />

      <header className="App-header">
        <div className="header-content">
          <img src='/512x512.png' className="App-logo" alt="logo" />
          <h1>BACKUPPER</h1>
        </div>
      </header>
      {isLoggedIn ? (
        <button className="google-login-button" onClick={handleLogoutClick}>
          Cerrar sesión de Google
        </button>
      ) : (
        <button className="google-login-button" onClick={handleAuthClick}>
          Conectar con Google Drive
        </button>
      )}

      <div className="top-controls">
        <div className="sort-controls">
          <button onClick={() => setSortOrder('recent')} className={sortOrder === 'recent' ? 'active' : ''}>
            Más Reciente
          </button>
          <button onClick={() => setSortOrder('name')} className={sortOrder === 'name' ? 'active' : ''}>
            Nombre
          </button>
          <button onClick={() => setSortOrder('size')} className={sortOrder === 'size' ? 'active' : ''}>
            Peso
          </button>
        </div>
        <div className="view-controls">
          <button onClick={() => setViewMode('list')} className={viewMode === 'list' ? 'active' : ''}>
            <List size={16} />
          </button>
          <button onClick={() => setViewMode('grid')} className={viewMode === 'grid' ? 'active' : ''}>
            <Grid size={16} />
          </button>
        </div>
      </div>
      <div className={`block ${viewMode === 'grid' ? 'grid-view' : ''}`}>
        {/* Muestra la lista de backups que ya hemos "subido" */}
        <AnimatePresence>
          {sortedBackups.map((backup, index) => (
            <motion.div
              key={backup.driveId}
              layout // Anima los cambios de layout
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: index * 0.05 } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="folder-info"
              style={viewMode === 'grid' && backup.cover ? { backgroundImage: `url(${backup.cover})` } : {}}
            >
              {viewMode === 'grid' && !backup.isUploading && (
                <div className="grid-hover-overlay">
                  <span>{formatBytes(backup.size)}</span>
                </div>
              )}
              <div className="game-cover" style={{ backgroundImage: `url(${backup.cover})` }}></div>
              <div className="info-and-actions">
                <div className="info-line">
                  <span className="folder-name">{backup.name}</span>
                  <span className="folder-size">{formatBytes(backup.size)}</span>
                </div>
                {backup.isUploading ? (
                  <div className="progress-bar-container">
                    <div className="progress-bar" style={{ width: `${uploads[backup.driveId]?.progress || 0}%` }}></div>
                    <span>{uploads[backup.driveId]?.progress || 0}%</span>
                  </div>
                ) : (
                  <div className={`actions-line ${viewMode === 'grid' ? 'icon-actions' : ''}`}>
                    <button className="action-button download-button" onClick={() => downloadBackup(backup)}>
                      {viewMode === 'list' ? 'Descargar' : <img src="/download.svg" alt="Descargar" width="18" />}
                    </button>
                    {deletingId === backup.driveId ? (
                      <div className="delete-indicator">
                        <div className="spinner"></div>
                      </div>
                    ) : (
                      <button className="action-button delete-button" onClick={() => handleDeleteRequest(backup)}>
                        {viewMode === 'list' ? 'Eliminar' : <img src="/delete.svg" alt="Eliminar" width="18" />}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {backupToDelete && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Confirmar Eliminación</h3>
            <p>¿Estás seguro que deseas eliminar "<strong>{backupToDelete.name}</strong>"?</p>
            <div className="modal-actions">
              <button className="modal-button cancel" onClick={() => setBackupToDelete(null)}>
                Cancelar
              </button>
              <button className="modal-button confirm" onClick={confirmDelete}>
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
      {showCoverModal && selectedFolder && (
        <CoverSelectionModal
          gameName={selectedFolder.name}
          onConfirm={(coverUrl, restorePath) => handleUpload(selectedFolder.name, coverUrl, restorePath)}
          onCancel={() => setShowCoverModal(false)}
        />
      )}
      {showRestoreModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>¡Descarga Completada!</h3>
            <p>Descripción:</p>
            <div className="restore-path">
              {showRestoreModal.description}
            </div>
            <div className="modal-actions">
              <button className="modal-button confirm" onClick={() => setShowRestoreModal(null)}>Entendido</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

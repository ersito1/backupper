import React, { useState, useEffect, useCallback } from 'react';
import '../App.css'; // Reutilizaremos los estilos que ya tienes

const STEAMGRIDDB_API_KEY = '3dba6cee41a3167df29f3aad6d26ae04';

function CoverSelectionModal({ gameName, onConfirm, onCancel }) {
    const [searchResults, setSearchResults] = useState([]);
    const [isSearching, setIsSearching] = useState(true);
    const [searchTerm, setSearchTerm] = useState(gameName);
    const [restorePath, setRestorePath] = useState('');
    const [selectedCover, setSelectedCover] = useState(null);

    const searchGameCover = useCallback(async (name) => {
        if (!name) {
            setIsSearching(false);
            return;
        }
        setIsSearching(true);
        setSearchResults([]); // Limpia resultados anteriores
        try {
            // 1. Buscar el ID del juego directamente en la API de SteamGridDB
            const searchUrl = `/api/v2/search/autocomplete/${encodeURIComponent(name)}`;
            const searchResponse = await fetch(searchUrl, {
                headers: { 'Authorization': `Bearer ${STEAMGRIDDB_API_KEY}` }
            });

            if (!searchResponse.ok) throw new Error('Error buscando el juego');
            const searchData = await searchResponse.json();

            if (searchData.success && searchData.data.length > 0) {
                const gameId = searchData.data[0].id;
                // 2. Usar el ID para obtener las portadas (grids) directamente
                const gridUrl = `/api/v2/grids/game/${gameId}?dimensions=600x900`;
                const gridResponse = await fetch(gridUrl, {
                    headers: { 'Authorization': `Bearer ${STEAMGRIDDB_API_KEY}` }
                });
                const gridData = await gridResponse.json();
                if (gridData.success && gridData.data.length > 0) {
                    // Actualizamos el estado con las portadas encontradas
                    setSearchResults(gridData.data);
                }
            }
        } catch (error) {
            console.error("Error buscando la portada del juego:", error);
            setSearchResults([]); // Aseguramos que los resultados estén vacíos en caso de error
        } finally {
            setIsSearching(false); // Ocultamos el spinner
        }
    }, []); // useCallback para evitar que la función se recree innecesariamente

    useEffect(() => {
        // Realiza la búsqueda inicial cuando el componente se monta
        searchGameCover(gameName);
    }, [gameName, searchGameCover]);

    const handleSearch = (e) => {
        e.preventDefault();
        // Llama a la función de búsqueda con el término actual del input
        searchGameCover(searchTerm);
    };

    const handleCoverClick = (coverUrl) => {
        setSelectedCover(coverUrl);
    };

    const handleConfirm = () => {
        // Llama a la función de confirmación con la portada seleccionada y la ruta
        onConfirm(selectedCover, restorePath);
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content cover-modal">
                <h3>Selecciona una portada para "{gameName}"</h3>
                <form onSubmit={handleSearch} className="search-form">
                    <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Buscar otro juego..." className="search-input" />
                    <button type="submit" className="search-button">Buscar</button>
                </form>
                {isSearching ? (
                    <div className="spinner-container">
                        <div className="spinner"></div>
                    </div>
                ) : (
                    <div className="cover-results">
                        {searchResults.length > 0 ? (
                            searchResults.map(cover => (
                                <div key={cover.id} className={`cover-image-container ${selectedCover === cover.url ? 'selected' : ''}`} onClick={() => handleCoverClick(cover.url)}>
                                    <img src={cover.url} alt={cover.id} className="cover-image" />
                                </div>
                            ))
                        ) : (
                            <p>No se encontraron portadas. Puedes continuar sin una.</p>
                        )}
                    </div>
                )}
                <div className="restore-path-input">
                    <input type="text" id="restorePath" value={restorePath} onChange={(e) => setRestorePath(e.target.value)} placeholder=" " />
                    <label htmlFor="restorePath">Descripción (opcional)</label>
                    <p className="input-hint">Esta nota se mostrará al descargar el backup. Puedes usarla para recordar la ruta o cualquier otro detalle.</p>
                </div>
                <div className="modal-actions">
                    <button className="modal-button cancel" onClick={onCancel}>Cancelar</button>
                    <button className="modal-button confirm" onClick={handleConfirm}>Confirmar y Subir</button>
                </div>
            </div>
        </div>
    );
}

export default CoverSelectionModal;
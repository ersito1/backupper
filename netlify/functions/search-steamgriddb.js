const fetch = require('node-fetch');

exports.handler = async function (event, context) {
    // Obtenemos el nombre del juego y el tipo de búsqueda de los parámetros de la URL
    const { gameName, searchType, gameId } = event.queryStringParameters || {};
    const STEAMGRIDDB_API_KEY = process.env.STEAMGRIDDB_API_KEY;

    if (!STEAMGRIDDB_API_KEY) {
        return {
            statusCode: 500,
            body: JSON.stringify({ error: 'La clave de API de SteamGridDB no está configurada en el servidor.' })
        };
    }

    let apiUrl;

    if (searchType === 'autocomplete' && gameName) {
        apiUrl = `https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(gameName)}`;
    } else if (searchType === 'grids' && gameId) {
        apiUrl = `https://www.steamgriddb.com/api/v2/grids/game/${gameId}?dimensions=600x900`;
    } else {
        return {
            statusCode: 400,
            body: JSON.stringify({ error: 'Parámetros de búsqueda inválidos.' })
        };
    }
    try {
        const response = await fetch(apiUrl, {
            headers: {
                'Authorization': `Bearer ${STEAMGRIDDB_API_KEY}`,
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            return {
                statusCode: response.status,
                body: JSON.stringify({ error: `Error desde la API de SteamGridDB: ${response.statusText}` })
            };
        }

        const data = await response.json();

        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        };

    } catch (error) {
        return {
            statusCode: 500,
            body: JSON.stringify({ error: `Error interno del servidor: ${error.message}` })
        };
    }
};

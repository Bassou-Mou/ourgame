const API_BASE_URL = 'http://localhost:8080/api/auth';

const api = {
    async register(username, email, password) {
        const response = await fetch(`${API_BASE_URL}/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, email, password }),
        });
        return this.handleResponse(response);
    },

    async login(username, password) {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, password }),
        });
        return this.handleResponse(response);
    },

    async handleResponse(response) {
        let data;
        const contentType = response.headers.get("content-type");

        if (contentType && contentType.includes("application/json")) {
            data = await response.json();
        } else {
            data = { message: await response.text() };
        }

        if (!response.ok) {
            // Le backend renvoie { message: "..." } en cas d'erreur (GlobalExceptionHandler)
            throw new Error(data.message || 'Une erreur est survenue');
        }
        return data;
    }
};

export default api;

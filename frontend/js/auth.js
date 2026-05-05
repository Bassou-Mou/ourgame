const auth = {
    saveSession(userData) {
        localStorage.setItem('amogus_token', userData.token);
        localStorage.setItem('amogus_user', JSON.stringify({
            id: userData.id,
            username: userData.username,
            email: userData.email
        }));
    },

    getToken() {
        return localStorage.getItem('amogus_token');
    },

    getUser() {
        const user = localStorage.getItem('amogus_user');
        return user ? JSON.parse(user) : null;
    },

    logout() {
        localStorage.removeItem('amogus_token');
        localStorage.removeItem('amogus_user');
        window.location.href = 'login.html';
    },

    isLoggedIn() {
        return !!this.getToken();
    },

    checkAuth() {
        if (!this.isLoggedIn() && !window.location.pathname.includes('login.html') && !window.location.pathname.includes('register.html')) {
            window.location.href = 'login.html';
        }
    }
};

export default auth;

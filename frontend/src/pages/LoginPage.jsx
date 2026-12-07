import { useState } from 'react';

import { useNavigate } from 'react-router-dom';

import { Link } from 'react-router-dom';

import { loginUser }
    from '../services/authService';

import { useAuth }
    from '../context/AuthContext';
import { getAuthErrorText } from '../utils/authErrorText';

function LoginPage() {

    const navigate = useNavigate();

    const { login } = useAuth();

    const [email, setEmail] =
        useState('');

    const [password, setPassword] =
        useState('');

    const [error, setError] =
        useState('');

    const [showError, setShowError] =
        useState(false);

    async function handleSubmit(e) {

        e.preventDefault();

        try {

            setError('');

            const data =
                await loginUser(
                    email,
                    password
                );

            login(data.token);

            navigate('/tests');

        } catch (err) {

            if (err.response?.data?.error) {

                setError(getAuthErrorText(
                    err.response.data.error,
                    'Не удалось войти. Проверьте данные и попробуйте ещё раз.'
                ));

                setShowError(true);

                setTimeout(() => {

                    setShowError(false);

                }, 5000);

            } else {

                setError('Не удалось войти. Проверьте подключение и попробуйте ещё раз.');

                setShowError(true);

                setTimeout(() => {

                    setShowError(false);

                }, 5000);

            }

        }

    }

    return (

        <div className="auth-page">

            <div className="auth-container">
    
                <div className="auth-layout">
        
                    <div className="auth-banner">
        
                        <h1 className="banner-title">
                            Добро пожаловать в ТестМенеджер
                        </h1>
        
                        <p className="banner-subtitle">
                            Создавайте тесты, работайте со студентами
                            и отслеживайте результаты в одном месте.
                        </p>
        
                        <div className="banner-features">
        
                            <div className="feature-item">
                                Удобная платформа для тестирования
                            </div>
        
                            <div className="feature-item">
                                Аналитика успеваемости
                            </div>
        
                            <div className="feature-item">
                                Простой и понятный интерфейс
                            </div>
        
                        </div>
        
                    </div>
        
                    <div className="auth-card">
        
                        <h1 className="auth-title">
                            С возвращением!
                        </h1>
        
                        <p className="auth-subtitle">
                            Войдите в свой аккаунт
                        </p>
        
                        <form onSubmit={handleSubmit}>
        
                            <input
                                className="input"
                                type="email"
                                placeholder="Электронная почта"
                                value={email}
                                onChange={(e) =>
                                    setEmail(e.target.value)
                                }
                            />
        
                            <input
                                className="input"
                                type="password"
                                placeholder="Пароль"
                                value={password}
                                onChange={(e) =>
                                    setPassword(e.target.value)
                                }
                            />
        
                            <button
                                className="btn-primary auth-btn"
                                type="submit"
                            >
                                Войти
                            </button>
        
                        </form>
        
                        <Link
                            className="auth-link"
                            to="/register"
                        >
                            Создать аккаунт
                        </Link>
        
                        <Link
                            className="forgot-password-link"
                            to="/forgot-password"
                        >
                            Забыли пароль?
                        </Link>
        
                    </div>
        
                </div>

                {
                    showError && (
                        <div className="error-message">
                            {error}
                        </div>
                    )
                }
            </div>

        </div>

    );

}

export default LoginPage;

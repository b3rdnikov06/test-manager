import {
    useState
} from 'react';

import {
    useNavigate
} from 'react-router-dom';

import {
    register
} from '../services/authService';

import ErrorToast
    from '../components/ErrorToast';

import {
    Link
} from 'react-router-dom';
import { getAuthErrorText } from '../utils/authErrorText';

function RegisterPage() {

    const navigate =
        useNavigate();

    const [email, setEmail] =
        useState('');

    const [password, setPassword] =
        useState('');

    const [role, setRole] =
        useState('student');

    const [error, setError] =
        useState('');
    
    const [firstName, setFirstName] =
        useState('');
    
    const [lastName, setLastName] =
        useState('');

    async function handleSubmit(e) {

        e.preventDefault();

        try {

            setError('');

            await register({
                first_name: firstName,
                last_name: lastName,
                email,
                password,
                role
            });

            navigate('/login');

        } catch (err) {

            setError(getAuthErrorText(
                err.response?.data?.error,
                'Не удалось создать аккаунт. Проверьте данные и попробуйте ещё раз.'
            ));
            
            setTimeout(() => {
            
                setError('');
            
            }, 5000);
        }
    }

    return (

        <div className="auth-page">
    
            <div className="auth-container">
    
                <div className="auth-layout">
    
                    <div className="auth-banner">
    
                        <h1 className="banner-title">
                            Присоединяйтесь к ТестМенеджеру
                        </h1>
    
                        <p className="banner-subtitle">
                            Создавайте тесты, работайте со студентами
                            и удобно отслеживайте результаты.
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
                        Создать аккаунт
                    </h1>

                    <p className="auth-subtitle">
                        Заполните данные для регистрации
                    </p>

                    <form
                        onSubmit={handleSubmit}
                    >


                        <input
                            className="input"
                            type="text"
                            placeholder="Имя"
                            value={firstName}
                            onChange={e =>
                                setFirstName(
                                    e.target.value
                                )
                            }
                        />

                        <input
                            className="input"
                            type="text"
                            placeholder="Фамилия"
                            value={lastName}
                            onChange={e =>
                                setLastName(
                                    e.target.value
                                )
                            }
                        />

                            <input
                                className="input"
                                type="email"
                                placeholder="Электронная почта"
                                value={email}
                                onChange={e =>
                                    setEmail(
                                        e.target.value
                                    )
                                }
                            />

                            <input
                                className="input"
                                type="password"
                                placeholder="Пароль (не менее 8 символов)"
                                value={password}
                                onChange={e =>
                                    setPassword(
                                        e.target.value
                                    )
                                }
                            />

                        <div>

                            <select
                                className="input"
                                value={role}
                                onChange={e =>
                                    setRole(
                                        e.target.value
                                    )
                                }
                            >

                                <option value="student">
                                    Студент
                                </option>

                                <option value="teacher">
                                    Преподаватель
                                </option>

                            </select>

                        </div>

                        <button
                            className="btn-primary auth-btn"
                            type="submit"
                        >
                            Зарегистрироваться
                        </button>

                    </form>

                    <Link
                        className="auth-link"
                        to="/login"
                    >
                        Уже есть аккаунт? Войти
                    </Link>

                    <ErrorToast
                        message={error}
                        onClose={() =>
                            setError('')
                        }
                    />

                    </div>

                </div>

            </div>

        </div>

    );
}

export default RegisterPage;

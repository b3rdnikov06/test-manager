import {
    useState
} from 'react';

import {
    resetPassword
} from '../services/usersService';

import {
    Link
} from 'react-router-dom';

import ErrorToast
    from '../components/ErrorToast';

function ForgotPasswordPage() {

    const [email, setEmail] =
        useState('');

    const [code, setCode] =
        useState('');

    const [generatedCode, setGeneratedCode] =
        useState('');

    const [newPassword, setNewPassword] =
        useState('');

    const [
        confirmPassword,
        setConfirmPassword
    ] = useState('');

    const [message, setMessage] =
        useState('');

    const [showResetForm, setShowResetForm] =
        useState(false);

    function handleSendCode() {

        const mockCode =
            Math.floor(
                1000 + Math.random() * 9000
            ).toString();

        setMessage(
            'Отправляем код…'
        );

        setTimeout(() => {

            setGeneratedCode(mockCode);

            setMessage(
                `Демонстрационный код: ${mockCode}`
            );

            setShowResetForm(true);

        }, 2000);
    }

    async function handleResetPassword(e) {

        e.preventDefault();

        if (code !== generatedCode) {

            setMessage(
                'Неверный код. Проверьте его и попробуйте ещё раз.'
            );

            return;
        }

        if (newPassword.length < 8) {

            setMessage(
                'Пароль должен содержать не менее 8 символов.'
            );
        
            return;
        }

        if (newPassword !== confirmPassword) {

            setMessage(
                'Пароли не совпадают.'
            );

            return;
        }

        try {

            const data =
                await resetPassword({
                    email,
                    new_password: newPassword
                });
        
            setMessage(
                data.message === 'Password reset successful'
                    ? 'Пароль успешно изменён.'
                    : data.message
            );
        
        } catch (err) {
        
            setMessage(
                err.response?.data?.error === 'User not found'
                    ? 'Аккаунт с таким адресом не найден.'
                    : err.response?.data?.error === 'All fields are required'
                        ? 'Заполните все поля.'
                        : err.response?.data?.error === 'Password must contain at least 8 characters'
                            ? 'Пароль должен содержать не менее 8 символов.'
                            : 'Не удалось изменить пароль. Попробуйте ещё раз.'
            );
        }
    }

    return (

        <div className="auth-page">
    
            <div className="auth-container">
    
                <div className="auth-layout">
    
                    <div className="auth-banner">
    
                        <h1 className="banner-title">
                            Восстановление пароля
                        </h1>
    
                        <p className="banner-subtitle">
                            Быстро и безопасно восстановите
                            доступ к своему аккаунту.
                        </p>
    
                        <div className="banner-features">
    
                            <div className="feature-item">
                                Безопасная смена пароля
                            </div>
    
                            <div className="feature-item">
                                Быстрое восстановление доступа
                            </div>
    
                            <div className="feature-item">
                                Простой и понятный интерфейс
                            </div>
    
                        </div>
    
                    </div>
    
                    <div className="auth-card">

                    <h1 className="auth-title">
                        Забыли пароль?
                    </h1>

                    <p className="auth-subtitle">
                        Введите адрес электронной почты
                    </p>

                    <div>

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

                </div>

                {
                    !showResetForm && (

                        <button
                            className="btn-primary auth-btn"
                            type="button"
                            onClick={handleSendCode}
                        >
                            Отправить код
                        </button>

                    )
                }

                {
                    showResetForm && (

                        <form
                            onSubmit={
                                handleResetPassword
                            }
                        >

                            <input
                                className="input"
                                type="text"
                                placeholder="Код подтверждения"
                                value={code}
                                onChange={e =>
                                    setCode(
                                        e.target.value
                                    )
                                }
                            />

                            <input
                                className="input"
                                type="password"
                                placeholder="Новый пароль"
                                value={newPassword}
                                onChange={e =>
                                    setNewPassword(
                                        e.target.value
                                    )
                                }
                            />

                            <input
                                className="input"
                                type="password"
                                placeholder="Повторите новый пароль"
                                value={confirmPassword}
                                onChange={e =>
                                    setConfirmPassword(
                                        e.target.value
                                    )
                                }
                            />

                            <button
                                className="btn-primary auth-btn"
                                type="submit"
                            >
                                Изменить пароль
                            </button>

                        </form>
                    )
                }

                <Link
                    className="auth-link"
                    to="/login"
                >
                    Вернуться ко входу
                </Link>

                <Link
                    className="forgot-password-link"
                    to="/register"
                >
                    Создать аккаунт
                </Link>

                </div>

                </div>

                {
                    message && (
                        <ErrorToast
                            message={message}
                            onClose={() =>
                                setMessage('')
                            }
                        />
                    )
                }

            </div>

        </div>

    );
}

export default ForgotPasswordPage;

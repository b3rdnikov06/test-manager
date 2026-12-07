import { Link } from 'react-router-dom';

import { useAuth }
    from '../context/AuthContext';

import '../styles/components/navbar.css';

function Navbar() {

    const {
        user,
        logout
    } = useAuth();

    return (

        <header className="navbar">

            <div className="navbar-left">

            <Link
                className="navbar-logo"
                to="/"
            >
                ТестМенеджер
            </Link>

            </div>

            <div className="navbar-right">

                {
                    user
                        ? (
                            <>

                                <nav className="navbar-links">

                                    <Link to="/tests">
                                        Тесты
                                    </Link>

                                    {
                                        user?.role === 'student' && (
                                            <Link
                                                to={`/students/${user.id}`}
                                            >
                                                Мои результаты
                                            </Link>
                                        )
                                    }

                                    <Link to="/profile">
                                        Мой профиль
                                    </Link>

                                    {
                                        user?.role === 'teacher' && (
                                            <>
                                                <Link
                                                    to="/tests/teacher"
                                                >
                                                    Мои тесты
                                                </Link>

                                                <Link
                                                    to="/tests/create"
                                                >
                                                    Создать тест
                                                </Link>

                                                <Link to="/students">
                                                    Студенты
                                                </Link>
                                            </>
                                        )
                                    }

                                </nav>

                                <div className="navbar-user">

                                    <div className="navbar-user-info">

                                        <div className="navbar-avatar">

                                            {
                                                user.avatar
                                                    ? (
                                                            <img
                                                            src={user.avatar}
                                                            alt="Аватар"
                                                        />
                                                    )
                                                    : (
                                                        <span>
                                                            {user.first_name?.[0]}
                                                        </span>
                                                    )
                                            }

                                        </div>

                                        <div className="navbar-user-text">

                                            <span className="navbar-username">

                                                {user.first_name}
                                                {' '}
                                                {user.last_name}

                                            </span>

                                            <span className="navbar-role">

                                                {user.role === 'teacher' ? 'Преподаватель' : 'Студент'}

                                            </span>

                                        </div>

                                    </div>

                                    <button
                                        className="logout-btn"
                                        onClick={logout}
                                    >
                                        Выйти
                                    </button>

                                </div>

                            </>
                        )
                        : (
                            <Link
                                className="login-link"
                                to="/login"
                            >
                                Войти
                            </Link>
                        )
                }

            </div>

        </header>

    );
}

export default Navbar;

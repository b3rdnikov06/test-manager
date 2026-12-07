import { getErrorText } from '../utils/uiText';
import {
    useEffect,
    useState
} from 'react';

import {
    useNavigate
} from 'react-router-dom';

import {
    getStudents
} from '../services/usersService';

import ErrorToast
    from '../components/ErrorToast';

function StudentsPage() {

    const navigate =
        useNavigate();

    const [students, setStudents] =
        useState([]);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState('');

    function showError(message) {

        setError(message);

        setTimeout(() => {

            setError('');

        }, 5000);
    }

    useEffect(() => {

        async function fetchStudents() {

            try {

                const data =
                    await getStudents();

                setStudents(data);

            } catch (err) {

                showError(
                    getErrorText(err.response?.data?.error, 'Не удалось загрузить список студентов. Попробуйте ещё раз.')
                );

            } finally {

                setLoading(false);
            }
        }

        fetchStudents();

    }, []);

    if (loading) {

        return (
            <p>
                Загрузка…
            </p>
        );
    }

    return (

        <div className="profile-page">

            <ErrorToast
                message={error}
                onClose={() =>
                    setError('')
                }
            />

            <div className="page-header">

                <h1 className="page-title">
                    Студенты
                </h1>

                <p className="card-description">

                    Управляйте списком студентов
                    и просматривайте их результаты

                </p>

            </div>

            {
                students.length === 0
                    ? (

                        <div className="empty-state">

                            <h2>
                                Пока нет студентов.
                            </h2>

                            <p>
                                Зарегистрировавшиеся студенты появятся здесь.
                            </p>

                        </div>

                    ) : (

                        <div className="students-grid">

                            {
                                students.map((student, index) => (

                                    <div
                                        key={student.id}
                                        className="student-card"
                                    >

                                        <div className="student-card-top">

                                            <div className="profile-avatar">

                                                {
                                                    student.avatar
                                                        ? (

                                                            <img
                                                                src={student.avatar}
                                                                alt="Аватар"
                                                            />

                                                        ) : (

                                                            <>
                                                                {
                                                                    student.first_name?.[0]
                                                                }
                                                                {
                                                                    student.last_name?.[0]
                                                                }
                                                            </>
                                                        )
                                                }

                                            </div>

                                            <div className="student-info">

                                                <h2>

                                                    {index + 1}.
                                                    {' '}

                                                    {
                                                        student.first_name
                                                    }
                                                    {' '}
                                                    {
                                                        student.last_name
                                                    }

                                                </h2>

                                                <p>
                                                    {student.email}
                                                </p>

                                            </div>

                                        </div>

                                        <button
                                            className="btn-primary"
                                            type="button"
                                            onClick={() =>
                                                navigate(
                                                    `/students/${student.id}`
                                                )
                                            }
                                        >
                                            Посмотреть результаты
                                        </button>

                                    </div>
                                ))
                            }

                        </div>
                    )
            }

        </div>
    );
}

export default StudentsPage;

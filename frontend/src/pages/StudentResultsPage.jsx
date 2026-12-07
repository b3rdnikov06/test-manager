import { getErrorText } from '../utils/uiText';
import {
    useEffect,
    useState
} from 'react';

import {
    useParams,
    useNavigate
} from 'react-router-dom';

import {
    getStudentResults
} from '../services/resultsService';

function StudentResultsPage() {

    const { id } =
        useParams();

    const navigate =
        useNavigate();

    const [results, setResults] =
        useState(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState('');

    useEffect(() => {

        async function fetchResults() {

            try {

                const data =
                    await getStudentResults(id);


                setResults(data);

            } catch (err) {

                setError(
                    getErrorText(err.response?.data?.error, 'Не удалось загрузить результаты. Попробуйте ещё раз.')
                );

            } finally {

                setLoading(false);
            }
        }

        fetchResults();

    }, [id]);

    if (loading) {
        return <p>Загрузка…</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }

    return (

        <div className="results-page">

            <h1 className="page-title">
                Результаты студента
            </h1>

            <div className="student-profile-card">

            <div className="student-avatar">

                {
                    results.avatar
                        ? (

                            <img
                                src={results.avatar}
                                alt="Аватар"
                            />

                        ) : (

                            <span>
                                {results.first_name?.[0]}
                            </span>
                        )
                }

            </div>

            <div className="student-info">

                <h2>

                    {results.first_name}
                    {' '}
                    {results.last_name}

                </h2>

                <p>
                    {results.email}
                </p>

            </div>

            </div>

            <h2 className="section-title">
                Статистика
            </h2>

            <div className="stats-grid">

            <div className="stat-card">

                <span className="stat-label">
                    Завершённые тесты
                </span>

                <span className="stat-value">
                    {results.completed_tests}
                </span>

            </div>

            <div className="stat-card">

                <span className="stat-label">
                    Средний результат
                </span>

                <span className="stat-value">
                    {results.average_score}%
                </span>

            </div>

            <div className="stat-card">

                <span className="stat-label">
                    Лучший результат
                </span>

                <span className="stat-value">
                    {results.best_score}%
                </span>

            </div>

            <div className="stat-card">

                <span className="stat-label">
                    Самый низкий результат
                </span>

                <span className="stat-value">
                    {results.worst_score}%
                </span>

            </div>

        </div>

            {

                results.attempts.length === 0
                ? (

                    <p>
                        Нет завершённых тестов.
                    </p>

                ) : (

                results.attempts.map(result => (

                    <div
                        key={result.attempt_id}
                        className="attempt-card"
                    >

                        <h3 className="attempt-title">
                            {result.title}
                        </h3>

                        <div className="attempt-stats">

                            <div className="attempt-stat">

                                <span className="attempt-stat-label">
                                    Баллы
                                </span>

                                <span className="attempt-stat-value">

                                    {result.score}
                                    /
                                    {result.total}

                                </span>

                            </div>

                            <div className="attempt-stat">

                                <span className="attempt-stat-label">
                                    Процент
                                </span>

                                <span className="attempt-stat-value">

                                    {result.percentage}%

                                </span>

                            </div>

                            <div className="attempt-stat">

                                <span className="attempt-stat-label">
                                    Длительность
                                </span>

                                <span className="attempt-stat-value">

                                    {result.duration_minutes} мин.

                                </span>

                            </div>

                        </div>

                        <button
                            className="btn-primary"
                            type="button"
                            onClick={() =>
                                navigate(
                                    `/results/${result.attempt_id}`
                                )
                            }
                        >
                            Открыть результат
                        </button>

                    </div>
                ))
            )}

        </div>
    );
}

export default StudentResultsPage;

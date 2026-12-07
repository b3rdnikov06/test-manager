import { getErrorText } from '../utils/uiText';
import {
    useEffect,
    useState
} from 'react';

import {
    getTests
} from '../services/testsService';

import {
    useNavigate,
    useSearchParams
} from 'react-router-dom';

import {
    useAuth
} from '../context/AuthContext';

import ErrorToast from '../components/ErrorToast';

import {
    startAttempt
} from '../services/attemptsService';

function TestsPage() {

    const navigate =
        useNavigate();
    
    const { user } =
        useAuth();

    const [tests, setTests] =
        useState([]);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState('');
    
    const [searchParams, setSearchParams] =
        useSearchParams();
    
    const status =
        searchParams.get('status');
    
    function showError(message) {

        setError(message);
    
        setTimeout(() => {
    
            setError('');
    
        }, 10000);
    }

    async function handleStartTest(
        testId
    ) {
    
        try {
    
            const data =
                await startAttempt(
                    testId
                );
    
            navigate(
                `/attempt/${data.attempt_id}`
            );
    
        } catch (err) {
    
            showError(
                getErrorText(err.response?.data?.error, 'Не удалось начать тест. Попробуйте ещё раз.')
            );
        }
    }

    useEffect(() => {

        async function fetchTests() {

            try {

                const data =
                    await getTests();

                setTests(data);

            } catch (err) {

                showError(
                    getErrorText(err.response?.data?.error, 'Не удалось загрузить тесты. Попробуйте ещё раз.')
                );

            } finally {

                setLoading(false);
            }
        }

        fetchTests();

    }, []);

    const filteredTests =
    status === 'completed'
        ? tests.filter(
            test => test.is_completed
        )
        : status === 'progress'
            ? tests.filter(
                test =>
                    test.attempt_id &&
                    !test.is_completed
            )
        : status === 'not-started'
            ? tests.filter(
                test => !test.attempt_id
            )
            : tests;

    if (loading) {
        return <p>Загружаем тесты…</p>;
    }

    return (

        <div className="tests-page">

            <ErrorToast
                message={error}
                onClose={() =>
                    setError('')
                }
            />

            <h1>Доступные тесты</h1>

            {
                user?.role === 'student' && (

                    <div className="tests-filters">

                    <button
                        className="filter-btn"
                        type="button"
                        onClick={() =>
                            setSearchParams({})
                        }
                    >
                        Все
                    </button>

                    <button
                        className="filter-btn"
                        type="button"
                        onClick={() =>
                            setSearchParams({
                                status: 'completed'
                            })
                        }
                    >
                        Завершённые
                    </button>

                    <button
                        className="filter-btn"
                        type="button"
                        onClick={() =>
                            setSearchParams({
                                status: 'progress'
                            })
                        }
                    >
                        В процессе
                    </button>

                    <button
                        className="filter-btn"
                        type="button"
                        onClick={() =>
                            setSearchParams({
                                status: 'not-started'
                            })
                        }
                    >
                        Не начат
                    </button>

                </div>
                )
            }

            {
                filteredTests.length === 0
                    ? (

                        <p>
                            {
                                status === 'completed'
                                    ? 'Пока нет завершённых тестов.'
                                    : status === 'progress'
                                        ? 'Нет тестов, которые сейчас проходят.'
                                        : status === 'not-started'
                                            ? 'Нет тестов, которые ещё не начаты.'
                                            : 'Пока нет доступных тестов.'
                            }
                        </p>

                    ) : (

                        filteredTests.map(test => (

                            <div
                                key={test.id}
                                className="test-card"
                            >

                                <h3 className="test-title">

                                    {test.id}.
                                    {' '}

                                    {test.title}

                                </h3>

                                {
                                    user?.role === 'student' && (

                                        <p className="test-status">
                                            {' '}

                                            {
                                                !test.attempt_id
                                                    ? 'Не начат'
                                                    : test.is_completed
                                                        ? 'Завершён'
                                                        : 'В процессе'
                                            }

                                        </p>
                                    )
                                }

                                <p className="test-description">
                                    {test.description}
                                </p>

                                <p className="test-time">
                                    Время на прохождение:
                                    {' '}
                                    {test.time_limit}
                                    {' '}
                                    мин.
                                </p>

                                {
                                    test.is_published &&
                                    user?.role === 'teacher' && (
                                
                                        <div className="test-actions">
                                
                                            <button
                                                className="btn-primary"
                                                type="button"
                                                onClick={() =>
                                                    navigate(
                                                        `/results/tests/${test.id}`
                                                    )
                                                }
                                            >
                                                Посмотреть результаты
                                            </button>
                                
                                            <button
                                                className="btn-primary"
                                                type="button"
                                                onClick={() =>
                                                    navigate(
                                                        `/tests/${test.id}/view`
                                                    )
                                                }
                                            >
                                                Посмотреть тест
                                            </button>
                                
                                        </div>
                                    )
                                }

                                {
                                    test.is_published &&
                                    user?.role === 'student' &&
                                    !test.attempt_id && (

                                        <button
                                            className="btn-primary"
                                            type="button"
                                            onClick={() =>
                                                handleStartTest(
                                                    test.id
                                                )
                                            }
                                        >
                                            Начать тест
                                        </button>
                                    )
                                }

                                {
                                    test.is_published &&
                                    user?.role === 'student' &&
                                    test.attempt_id &&
                                    !Boolean(test.is_completed) && (

                                        <button
                                            className="btn-primary"
                                            type="button"
                                            onClick={() =>
                                                navigate(
                                                    `/attempt/${test.attempt_id}`
                                                )
                                            }
                                        >
                                            Продолжить тест
                                        </button>
                                    )
                                }

                                {
                                    test.is_published &&
                                    user?.role === 'student' &&
                                    Boolean(test.is_completed) && (

                                        <button
                                            className="btn-primary"
                                            type="button"
                                            onClick={() =>
                                                navigate(
                                                    `/results/${test.attempt_id}`
                                                )
                                            }
                                        >
                                            Посмотреть результат
                                        </button>
                                    )
                                }

                            </div>
                        ))
                    )
            }

        </div>
    );
}

export default TestsPage;

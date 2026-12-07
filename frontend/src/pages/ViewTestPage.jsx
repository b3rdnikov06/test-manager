import { getErrorText } from '../utils/uiText';
import {
    useEffect,
    useState
} from 'react';

import {
    useParams
} from 'react-router-dom';

import {
    getFullTest
} from '../services/testsService';

import ErrorToast
    from '../components/ErrorToast';
import { getQuestionTypeLabel } from '../utils/uiText';

function ViewTestPage() {

    const { id } =
        useParams();

    const [test, setTest] =
        useState(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState('');

    function showError(message) {

        setError(message);

        setTimeout(() => {

            setError('');

        }, 10000);
    }

    useEffect(() => {

        async function fetchTest() {

            try {

                const data =
                    await getFullTest(id);

                setTest(data);

            } catch (err) {

                showError(
                    getErrorText(err.response?.data?.error, 'Не удалось загрузить тест. Попробуйте ещё раз.')
                );

            } finally {

                setLoading(false);
            }
        }

        fetchTest();

    }, [id]);

    if (loading) {

        return (
            <p>
                Загрузка…
            </p>
        );
    }

    return (

        <div className="results-page">

            <ErrorToast
                message={error}
                onClose={() =>
                    setError('')
                }
            />

            <div className="student-profile-card">

                <div className="student-info">

                    <h1 className="page-title">
                        {test.title}
                    </h1>

                    <p>
                        {test.description}
                    </p>

                </div>

            </div>

            <div className="stats-grid">

                <div className="stat-card">

                    <span className="stat-label">
                        Вопросы
                    </span>

                    <span className="stat-value">
                        {test.questions.length}
                    </span>

                </div>

                <div className="stat-card">

                    <span className="stat-label">
                        Ограничение по времени
                    </span>

                    <span className="stat-value">
                        {test.time_limit} мин.
                    </span>

                </div>

            </div>

            {
                test.questions.map((question, index) => (

                    <div
                        key={question.id}
                        className="question-card"
                    >

                        <div className="question-header">

                            <h3 className="question-title">

                                {index + 1}.
                                {' '}
                                {question.text}

                            </h3>

                            <div className="question-type">

                                {getQuestionTypeLabel(question.type)}

                            </div>

                        </div>

                        <div className="answers-list">

                            {
                                question.answers.map(answer => (

                                    <div
                                        key={answer.id}
                                        className={`
                                            answer-option
                                            ${
                                                Boolean(answer.is_correct)
                                                    ? 'correct-selected-answer'
                                                    : ''
                                            }
                                        `}
                                    >

                                        <div className="answer-row">

                                            <p className="answer-text">

                                                {answer.text}

                                            </p>

                                            {
                                                Boolean(answer.is_correct) && (

                                                    <div className="answer-tags">

                                                        <span
                                                            className="
                                                                answer-tag
                                                                correct-tag
                                                            "
                                                        >
                                                            Правильный ответ
                                                        </span>

                                                    </div>
                                                )
                                            }

                                        </div>

                                    </div>
                                ))
                            }

                        </div>

                    </div>
                ))
            }

        </div>
    );
}

export default ViewTestPage;

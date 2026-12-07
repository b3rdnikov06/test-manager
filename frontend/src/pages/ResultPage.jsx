import { getErrorText } from '../utils/uiText';
import {
    useEffect,
    useState
} from 'react';

import {
    useParams
} from 'react-router-dom';

import {
    getAttemptResult
} from '../services/resultsService';

import ErrorToast from '../components/ErrorToast';
import { getQuestionTypeLabel } from '../utils/uiText';

function ResultPage() {

    const { id } =
        useParams();

    const [data, setData] =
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

        async function fetchResult() {

            try {

                const result =
                    await getAttemptResult(id);

                setData(result);

            } catch (err) {

                showError(
                    getErrorText(err.response?.data?.error, 'Не удалось загрузить результат. Попробуйте ещё раз.')
                );

            } finally {

                setLoading(false);
            }
        }

        fetchResult();

    }, [id]);

    if (loading) {
        return <p>Загружаем результат…</p>;
    }

    return (

        <div className="result-page">

            <ErrorToast
                message={error}
                onClose={() =>
                    setError('')
                }
            />

            <h1 className="page-title">
                Результат попытки
            </h1>

            <div className="result-summary">

                <div className="summary-card">

                    <span className="summary-label">
                        Номер попытки
                    </span>

                    <span className="summary-value">
                        #{data.attempt_id}
                    </span>

                </div>

                <div className="summary-card">

                    <span className="summary-label">
                        Номер студента
                    </span>

                    <span className="summary-value">
                        #{data.user_id}
                    </span>

                </div>

                <div className="summary-card">

                    <span className="summary-label">
                        Баллы
                    </span>

                    <span className="summary-value">

                        {data.score}
                        /
                        {data.total}

                    </span>

                </div>

                <div className="summary-card">

                    <span className="summary-label">
                        Процент
                    </span>

                    <span className="summary-value">
                        {data.percentage}%
                    </span>

                </div>

            </div>

            {
                data.questions.map((question, index) => (

                        <div
                            key={question.question_id}
                            className="question-card"
                        >

                        <h3 className="question-title">

                            {index + 1}.
                            {' '}

                            {question.question_text}

                        </h3>

                        <div className="question-type">

                            {getQuestionTypeLabel(question.type)}

                        </div>

                        {
                            question.type === 'text'
                            ? (
                        
                                <div className="text-answer-wrapper">
                        
                                    <div className="text-answer-card">
                        
                                        <div className="text-answer-top">
                        
                                            <span className="text-answer-label">
                                                Ответ студента
                                            </span>
                        
                                            {
                                                question.text_answer ===
                                                question.answers.find(
                                                    answer => answer.is_correct
                                                )?.text && (
                        
                                                    <span
                                                        className="
                                                            answer-tag
                                                            correct-tag
                                                        "
                                                    >
                                                        Правильный ответ
                                                    </span>
                                                )
                                            }
                        
                                        </div>
                        
                                        <p className="text-answer-value">
                        
                                            {
                                                question.text_answer ||
                                                'Нет ответа'
                                            }
                        
                                        </p>
                        
                                    </div>
                        
                                    <div className="text-answer-card">
                        
                                        <div className="text-answer-top">
                        
                                            <span className="text-answer-label">
                                                Правильный ответ
                                            </span>
                        
                                        </div>
                        
                                        <p className="text-answer-value">
                        
                                            {
                                                question.answers.find(
                                                    answer => answer.is_correct
                                                )?.text || 'Правильный ответ не задан'
                                            }
                        
                                        </p>
                        
                                    </div>
                        
                                </div>
                        
                            ) : (

                                    question.answers.map(answer => (

                                        <div
                                            key={answer.answer_id}
                                            className={`
                                                answer-option
                                                ${
                                                    answer.selected && answer.is_correct
                                                        ? 'correct-selected-answer'
                                                        : ''
                                                }
                                                ${
                                                    answer.selected && !answer.is_correct
                                                        ? 'wrong-selected-answer'
                                                        : ''
                                                }
                                                ${
                                                    !answer.selected && answer.is_correct
                                                        ? 'correct-answer'
                                                        : ''
                                                }
                                            `}
                                        >

                                        <div className="answer-row">

                                            <p className="answer-text">

                                                {answer.text}

                                            </p>

                                            <div className="answer-tags">

                                                {
                                                    Boolean(answer.selected) && (

                                                        <span
                                                            className={`
                                                                answer-tag
                                                                ${
                                                                    answer.is_correct
                                                                        ? 'selected-tag'
                                                                        : 'wrong-tag'
                                                                }
                                                            `}
                                                        >
                                                            Выбрано
                                                        </span>
                                                    )
                                                }

                                                {
                                                    Boolean(answer.is_correct) && (

                                                        <span
                                                            className="
                                                                answer-tag
                                                                correct-tag
                                                            "
                                                        >
                                                            Правильный ответ
                                                        </span>
                                                    )
                                                }

                                            </div>

                                            </div>


                                        </div>
                                    ))
                                )
                        }

                    </div>
                ))
            }

        </div>
    );
}

export default ResultPage;

import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import '../styles/pages/home-page.css';

const features = [
    {
        number: '01',
        title: 'Создавайте тесты',
        description: 'Собирайте вопросы в одном месте и задавайте время и число попыток.',
    },
    {
        number: '02',
        title: 'Проходите в удобном темпе',
        description: 'Отвечайте на вопросы и следите за оставшимся временем.',
    },
    {
        number: '03',
        title: 'Смотрите результаты',
        description: 'Возвращайтесь к истории попыток и разбирайте свои ответы.',
    },
];

function HomePage() {
    const { user } = useAuth();
    const primaryLink = user ? '/tests' : '/register';
    const primaryLabel = user ? 'Перейти к тестам' : 'Создать аккаунт';

    return (
        <div className="home-page">
            <section className="home-hero">
                <div className="home-hero-copy">
                    <span className="home-eyebrow">
                        <span className="home-eyebrow-dot" aria-hidden="true" />
                        Платформа для проверки знаний
                    </span>
                    <h1>Проверяйте свои знания. Отслеживайте прогресс.</h1>
                    <p className="home-hero-description">
                        Создавайте тесты, проходите задания и возвращайтесь к результатам —
                        всё в одном простом сервисе.
                    </p>
                    <div className="home-actions">
                        <Link className="home-button home-button-primary" to={primaryLink}>
                            {primaryLabel}
                            <span aria-hidden="true">→</span>
                        </Link>
                        {!user && (
                            <Link className="home-button home-button-secondary" to="/login">
                                Уже есть аккаунт? Войти
                            </Link>
                        )}
                    </div>
                    <p className="home-note">Для преподавателей и студентов</p>
                </div>

                <div className="home-preview" aria-label="Пример карточки теста">
                    <div className="home-preview-topline">
                        <span>ТЕСТИРОВАНИЕ</span>
                        <span className="home-preview-status">Готово к работе</span>
                    </div>
                    <div className="home-preview-icon" aria-hidden="true">✓</div>
                    <p className="home-preview-kicker">Ваш учебный процесс</p>
                    <h2>От задания до результата</h2>
                    <p className="home-preview-description">
                        Каждый этап собран в понятную последовательность.
                    </p>
                    <div className="home-preview-steps">
                        <div className="home-preview-step home-preview-step-done">
                            <span>1</span><div><strong>Тест</strong><small>Подготовлен преподавателем</small></div><b>✓</b>
                        </div>
                        <div className="home-preview-step home-preview-step-active">
                            <span>2</span><div><strong>Попытка</strong><small>Ответы и таймер</small></div><b>→</b>
                        </div>
                        <div className="home-preview-step">
                            <span>3</span><div><strong>Результат</strong><small>Оценка и история</small></div><b>·</b>
                        </div>
                    </div>
                </div>
                <div className="home-orbit home-orbit-one" aria-hidden="true" />
                <div className="home-orbit home-orbit-two" aria-hidden="true" />
            </section>

            <section className="home-features" aria-labelledby="home-features-title">
                <div className="home-section-heading">
                    <div>
                        <span className="home-section-label">Всё по делу</span>
                        <h2 id="home-features-title">Учёба в понятных шагах</h2>
                    </div>
                    <p>Инструменты для подготовки, прохождения и разбора тестов.</p>
                </div>
                <div className="home-feature-grid">
                    {features.map((feature) => (
                        <article className="home-feature-card" key={feature.number}>
                            <span className="home-feature-number">{feature.number}</span>
                            <h3>{feature.title}</h3>
                            <p>{feature.description}</p>
                            <span className="home-feature-arrow" aria-hidden="true">↗</span>
                        </article>
                    ))}
                </div>
            </section>

            <footer className="home-footer">
                <Link to="/" className="home-footer-brand">ТестМенеджер</Link>
                <span>Пространство для тестов и результатов</span>
            </footer>
        </div>
    );
}

export default HomePage;

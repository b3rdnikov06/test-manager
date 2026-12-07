const messages = {
    'All fields are required': 'Заполните все поля.',
    'Password must contain at least 8 characters': 'Пароль должен содержать не менее 8 символов.',
    'Invalid email': 'Введите корректный адрес электронной почты.',
    'Invalid role': 'Выберите роль: студент или преподаватель.',
    'Email already exists': 'Пользователь с таким адресом уже зарегистрирован.',
    'Internal server error': 'Внутренняя ошибка сервера. Попробуйте позже.',
    'User not found': 'Аккаунт с таким адресом не найден.',
    'Wrong password': 'Неверный пароль.',
};

export function getAuthErrorText(message, fallback) {
    return messages[message] || fallback;
}

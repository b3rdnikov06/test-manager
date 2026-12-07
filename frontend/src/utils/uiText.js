const apiMessages = {
    'All fields are required': 'Заполните все поля.',
    'Password must contain at least 8 characters': 'Пароль должен содержать не менее 8 символов.',
    'Invalid email': 'Введите корректный адрес электронной почты.',
    'Invalid role': 'Выберите роль: студент или преподаватель.',
    'Email already exists': 'Пользователь с таким адресом уже зарегистрирован.',
    'Internal server error': 'Внутренняя ошибка сервера. Попробуйте позже.',
    'User not found': 'Пользователь не найден.',
    'Wrong password': 'Неверный пароль.',
    'Test already completed': 'Этот тест уже завершён.',
    'Time limit exceeded. Test finished automatically': 'Время на тест истекло. Попытка завершена автоматически.',
    'Attempt not found': 'Попытка не найдена.',
    'Access denied': 'Недостаточно прав для выполнения этого действия.',
    'Answer text is required': 'Введите текст ответа.',
    'is_correct must be boolean': 'Укажите, является ли ответ правильным.',
    'Question not found': 'Вопрос не найден.',
    'Cannot modify published test': 'Нельзя изменить опубликованный тест.',
    'Single choice question can have only one correct answer': 'В вопросе с одним вариантом должен быть только один правильный ответ.',
    'Text question answer must be correct': 'Ответ в текстовом вопросе должен быть отмечен как правильный.',
    'Text question can have only one answer': 'Для текстового вопроса можно добавить только один ответ.',
    'Answer already exists for this question': 'Такой ответ уже добавлен к вопросу.',
    'Question text is required': 'Введите текст вопроса.',
    'Cannot modify question while test attempt is active': 'Нельзя изменить вопрос, пока проходит попытка теста.',
    'Question already exists': 'Такой вопрос уже существует.',
    'Published test cannot be edited': 'Опубликованный тест нельзя редактировать.',
    'Cannot delete the last question from the test. Delete the whole test instead.': 'Нельзя удалить последний вопрос. Вместо этого удалите весь тест.',
    'First name and last name are required': 'Укажите имя и фамилию.',
    'First name is too short': 'Имя слишком короткое.',
    'Last name is too short': 'Фамилия слишком короткая.',
    'Passwords do not match': 'Пароли не совпадают.',
    'Current password is incorrect': 'Текущий пароль указан неверно.',
    'Test not found': 'Тест не найден.',
    'Test not found or not published': 'Тест не найден или ещё не опубликован.',
    'You already started this test': 'Вы уже начали этот тест.',
    'question_id required': 'Не указан вопрос.',
    'Answer required': 'Укажите ответ.',
    'Choose answer OR text, not both': 'Выберите вариант ответа или введите текстовый ответ.',
    'Text answer cannot be empty': 'Текстовый ответ не может быть пустым.',
    'Invalid question id': 'Некорректный идентификатор вопроса.',
    'Text answer allowed only for text questions': 'Текстовый ответ доступен только для вопросов с текстовым ответом.',
    'Text question cannot use answer_id': 'Для текстового вопроса нельзя выбрать готовый вариант ответа.',
    'Text answer required': 'Введите текстовый ответ.',
    'Text answer already submitted': 'Ответ на этот вопрос уже отправлен.',
    'Only one answer allowed for single question': 'Для вопроса с одним вариантом выберите только один ответ.',
    'Invalid answer id': 'Некорректный идентификатор ответа.',
    'Answer already submitted': 'Этот ответ уже отправлен.',
    'No token': 'Войдите в аккаунт, чтобы продолжить.',
    'Token expired': 'Срок действия сессии истёк. Войдите снова.',
    'Invalid token': 'Сессия недействительна. Войдите снова.',
    'Test not completed yet': 'Тест ещё не завершён.',
    'Title is required': 'Введите название теста.',
    'time_limit is required': 'Укажите время на прохождение теста.',
    'The test should take between 5 and 30 minutes to complete.': 'Время на прохождение теста должно быть от 5 до 30 минут.',
    'The test should take between 5 and 30 minutes to complete': 'Время на прохождение теста должно быть от 5 до 30 минут.',
    'Test with this title already exists': 'Тест с таким названием уже существует.',
    'Invalid question type': 'Выберите корректный тип вопроса.',
    'Test not found or access denied': 'Тест не найден или у вас нет к нему доступа.',
    'Question already exists in this test': 'Такой вопрос уже есть в этом тесте.',
    'Test published successfully': 'Тест успешно опубликован.',
    'Test with active attempts cannot be edited': 'Нельзя изменить тест, пока по нему есть активные попытки.',
    'Test with attempts cannot be deleted': 'Нельзя удалить тест, по которому уже есть попытки.',
};

export function getErrorText(message, fallback) {
    if (!message) return fallback;
    if (apiMessages[message]) return apiMessages[message];
    return /[A-Za-z]/.test(message) ? fallback : message;
}

export function getRoleLabel(role) {
    return role === 'teacher' ? 'Преподаватель' : 'Студент';
}

export function getQuestionTypeLabel(type) {
    return {
        single: 'Один вариант ответа',
        multiple: 'Несколько вариантов ответа',
        text: 'Текстовый ответ',
    }[type] || type;
}

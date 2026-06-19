/*
 * basic_snake.c —— C 语言基础贪吃蛇模式
 * 说明：这是额外的基础版实现，不影响现有网页版 JavaScript 模式。
 * 运行环境：Windows 控制台；使用 WASD 控制方向，X 退出。
 */
#include <conio.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <windows.h>

#define WIDTH 40
#define HEIGHT 20
#define MAX_LEN (WIDTH * HEIGHT)

typedef struct {
    int x;
    int y;
} Point;

typedef enum {
    UP,
    DOWN,
    LEFT,
    RIGHT
} Direction;

static Point snake[MAX_LEN];
static int snakeLength;
static Point food;
static Direction direction;
static int score;
static int gameOver;

static void hideCursor(void) {
    HANDLE output = GetStdHandle(STD_OUTPUT_HANDLE);
    CONSOLE_CURSOR_INFO cursorInfo;
    GetConsoleCursorInfo(output, &cursorInfo);
    cursorInfo.bVisible = FALSE;
    SetConsoleCursorInfo(output, &cursorInfo);
}

static void moveCursorToTop(void) {
    COORD pos = {0, 0};
    SetConsoleCursorPosition(GetStdHandle(STD_OUTPUT_HANDLE), pos);
}

static int isSnakeBody(int x, int y) {
    for (int i = 0; i < snakeLength; i++) {
        if (snake[i].x == x && snake[i].y == y) {
            return 1;
        }
    }
    return 0;
}

static void generateFood(void) {
    do {
        food.x = rand() % WIDTH;
        food.y = rand() % HEIGHT;
    } while (isSnakeBody(food.x, food.y));
}

static void initGame(void) {
    snakeLength = 4;
    score = 0;
    gameOver = 0;
    direction = RIGHT;

    int startX = WIDTH / 2;
    int startY = HEIGHT / 2;
    for (int i = 0; i < snakeLength; i++) {
        snake[i].x = startX - i;
        snake[i].y = startY;
    }

    generateFood();
}

static void draw(void) {
    moveCursorToTop();

    printf("C语言基础贪吃蛇模式 | WASD移动 | X退出 | 得分: %d\n", score);

    for (int x = 0; x < WIDTH + 2; x++) printf("#");
    printf("\n");

    for (int y = 0; y < HEIGHT; y++) {
        printf("#");
        for (int x = 0; x < WIDTH; x++) {
            if (snake[0].x == x && snake[0].y == y) {
                printf("O");
            } else if (food.x == x && food.y == y) {
                printf("*");
            } else if (isSnakeBody(x, y)) {
                printf("o");
            } else {
                printf(" ");
            }
        }
        printf("#\n");
    }

    for (int x = 0; x < WIDTH + 2; x++) printf("#");
    printf("\n");
}

static void handleInput(void) {
    if (!_kbhit()) return;

    char key = (char)_getch();
    if ((key == 'w' || key == 'W') && direction != DOWN) {
        direction = UP;
    } else if ((key == 's' || key == 'S') && direction != UP) {
        direction = DOWN;
    } else if ((key == 'a' || key == 'A') && direction != RIGHT) {
        direction = LEFT;
    } else if ((key == 'd' || key == 'D') && direction != LEFT) {
        direction = RIGHT;
    } else if (key == 'x' || key == 'X') {
        gameOver = 1;
    }
}

static void update(void) {
    Point next = snake[0];

    if (direction == UP) next.y--;
    else if (direction == DOWN) next.y++;
    else if (direction == LEFT) next.x--;
    else if (direction == RIGHT) next.x++;

    if (next.x < 0 || next.x >= WIDTH || next.y < 0 || next.y >= HEIGHT) {
        gameOver = 1;
        return;
    }

    for (int i = 0; i < snakeLength; i++) {
        if (snake[i].x == next.x && snake[i].y == next.y) {
            gameOver = 1;
            return;
        }
    }

    int ateFood = (next.x == food.x && next.y == food.y);
    if (ateFood && snakeLength < MAX_LEN) {
        snakeLength++;
        score += 10;
    }

    for (int i = snakeLength - 1; i > 0; i--) {
        snake[i] = snake[i - 1];
    }
    snake[0] = next;

    if (ateFood) {
        generateFood();
    }
}

int main(void) {
    srand((unsigned int)time(NULL));
    system("cls");
    hideCursor();
    initGame();

    while (!gameOver) {
        draw();
        handleInput();
        update();
        Sleep(120);
    }

    draw();
    printf("游戏结束！最终得分: %d\n", score);
    printf("按任意键退出...\n");
    _getch();
    return 0;
}

// let boxes = document.querySelectorAll(".box");
// let resetBtn = document.querySelector("#reset-btn");
// let Newgame = document.querySelector("#New-btn");
// let msgcontainer = document.querySelector(".msg-container");
// let msg = document.querySelector("#msg");


// let turnO =true;

// const  winpatterns =[
//     [0,1,2],
//     [0,3,6],
//     [0,4,8],
//     [1,4,7],
//     [2,5,8],
//     [2,4,6],
//     [3,4,5],
//     [6,7,8],
// ];


// const resetGame = () =>{
//     turnO =true;
//     enableBoxes();
//     msgcontainer.classList.add("hide");
// }










//     boxes.forEach((box)  => {
//        box.addEventListener("click", () =>  {
//         console.log("box was clicked ");
//         if  (turnO) {
//             box.innerHTML ="O";
//             turnO =false;
//         } else{
//             box.innerHTML ="X";
//             turnO = true;
//         }
//         box.Disabled  = true;
//         checkwinner();
//        });
//     });


//     const DisableBoxes =() =>{
//         for (let box of boxes){
//         box.Disabled = true;
//         }
//     };

//     const enableBoxes =() =>{
//         for (let box of boxes){
//         box.Disabled = false;
//         box.innerHTML"";
//         }
//     };



// const ShowWinner = (winner) =>{
//     msg.innerHTML = `congratulations,Winner is ${winner}`;
//     msgcontainer.classList.remove("hide");
//     DisableBoxes();
// };


//     const  checkwinner = ()=>{
//         for( let pattern of winpatterns){
//             let pos1Val =boxes[pattern[0]].innerHTML;
//             let pos2Val =boxes[pattern[1]].innerHTML;
//             let pos3Val =boxes[pattern[2]].innerHTML;
//             if(pos1Val !="" && pos2Val !="" && pos3Val !=""){
//                 if(pos1Val === pos2Val && pos2Val === pos3Val){
//                     console.log("winner",pos1Val);
//                     ShowWinner(pos1Val);
//                 }
//             }
//         }
//     };

//     newGameBtn.addEventListener("click",resetGame);
//     resetBtn.addEventListener("click",resetGame);








let boxes = document.querySelectorAll(".box");
let resetBtn = document.querySelector("#reset-btn");
let newGameBtn = document.querySelector("#New-btn");
let msgcontainer = document.querySelector(".msg-container");
let msg = document.querySelector("#msg");
let turnText = document.querySelector("#turn-text");

let turnO = true;
let moveCount = 0; // To track draw

const winpatterns = [
    [0, 1, 2],
    [0, 3, 6],
    [0, 4, 8],
    [1, 4, 7],
    [2, 5, 8],
    [2, 4, 6],
    [3, 4, 5],
    [6, 7, 8]
];

// Function to update turn text
const updateTurnText = () => {
    if (moveCount < 9) {
        turnText.innerText = `Player ${turnO ? "O" : "X"}'s Turn`;
    }
};

const resetGame = () => {
    turnO = true;
    moveCount = 0;
    enableBoxes();
    msgcontainer.classList.add("hide");
    updateTurnText();
};

boxes.forEach((box) => {
    box.addEventListener("click", () => {
        if (turnO) {
            box.innerText = "O";
            turnO = false;
        } else {
            box.innerText = "X";
            turnO = true;
        }
        box.disabled = true;
        moveCount++;
        updateTurnText();
        
        let isWinner = checkwinner();
        
        // Draw Condition
        if (moveCount === 9 && !isWinner) {
            gameDraw();
        }
    });
});

const gameDraw = () => {
    msg.innerText = "Game Draw! Play Again";
    msgcontainer.classList.remove("hide");
    disableBoxes();
};

const disableBoxes = () => {
    for (let box of boxes) {
        box.disabled = true;
    }
};

const enableBoxes = () => {
    for (let box of boxes) {
        box.disabled = false;
        box.innerText = "";
        box.classList.remove("win"); // Remove winning highlight
    }
};

const showWinner = (winner, winningPattern) => {
    msg.innerText = `Congratulations! Winner is ${winner}`;
    msgcontainer.classList.remove("hide");
    
    // Highlight winning boxes
    winningPattern.forEach(index => {
        boxes[index].classList.add("win");
    });
    
    disableBoxes();
};

const checkwinner = () => {
    for (let pattern of winpatterns) {
        let pos1Val = boxes[pattern[0]].innerText;
        let pos2Val = boxes[pattern[1]].innerText;
        let pos3Val = boxes[pattern[2]].innerText;

        if (pos1Val !== "" && pos2Val !== "" && pos3Val !== "") {
            if (pos1Val === pos2Val && pos2Val === pos3Val) {
                showWinner(pos1Val, pattern);
                return true; // Return true if winner is found
            }
        }
    }
    return false;
};

newGameBtn.addEventListener("click", resetGame);
resetBtn.addEventListener("click", resetGame);

// Initialize turn text on load
updateTurnText();
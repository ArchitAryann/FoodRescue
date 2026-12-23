
// ==========================================
// 1. GET HTML ELEMENTS
// ==========================================

// Restaurant dashboard elements
const foodForm = document.getElementById("foodForm");
const foodList = document.getElementById("foodList");
const formStatusBanner = document.getElementById("formStatusBanner");

// NGO dashboard element
const ngoFoodList = document.getElementById("ngoFoodList");
const volunteerPickupList = document.getElementById("volunteerPickupList");


// ==========================================
// 2. GET SAVED FOOD LISTINGS
// ==========================================

let foodListings = [];
try {
    foodListings = JSON.parse(localStorage.getItem("foodListings")) || [];
    if (!Array.isArray(foodListings)) foodListings = [];
} catch {
    foodListings = [];
}


// Give older food listings an ID and a status
foodListings.forEach(function(food) {

    if (!food.id) {
        food.id = Date.now() + Math.random();
    }

    if (!food.status) {
        food.status = "available";
    }

});


// Save the updated listings safely (handles storage quota if thumbnail is too big)
function saveFoodListings() {
    try {
        localStorage.setItem(
            "foodListings",
            JSON.stringify(foodListings)
        );
        return true;
    } catch {
        // Fallback: strip embedded image thumbnails and retry so donation data is never lost
        const slimListings = foodListings.map(function(item) {
            if (!item.aiMetadata || !item.aiMetadata.imageRef) return item;
            return Object.assign({}, item, {
                aiMetadata: Object.assign({}, item.aiMetadata, { imageRef: "" })
            });
        });
        try {
            localStorage.setItem("foodListings", JSON.stringify(slimListings));
            return true;
        } catch {
            return false;
        }
    }
}

function showStatusMessage(message, isError) {
    if (formStatusBanner) {
        formStatusBanner.textContent = message;
        formStatusBanner.className = "form-status-banner " + (isError ? "error" : "success");
        formStatusBanner.hidden = false;
        setTimeout(function() {
            formStatusBanner.hidden = true;
        }, 5000);
        return;
    }

    // Inline fallback banner on NGO/Volunteer dashboards
    const existing = document.getElementById("dashboardToast");
    if (existing) existing.remove();
    const toast = document.createElement("div");
    toast.id = "dashboardToast";
    toast.className = "dashboard-toast " + (isError ? "error" : "success");
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(function() {
        toast.remove();
    }, 3500);
}


// ==========================================
// 3. CREATE A FOOD CARD
// ==========================================

function displayFood(food, container) {

    const foodCard = document.createElement("div");
    foodCard.className = "food-card";

    // Optional AI-scanned thumbnail reference (restricted to safe data:image/jpeg base64)
    if (
        food.aiMetadata &&
        typeof food.aiMetadata.imageRef === "string" &&
        food.aiMetadata.imageRef.startsWith("data:image/jpeg;base64,")
    ) {
        const img = document.createElement("img");
        img.className = "food-card-thumb";
        img.src = food.aiMetadata.imageRef;
        img.alt = food.name || "Surplus food photo";
        foodCard.appendChild(img);
    }

    const heading = document.createElement("h3");
    heading.textContent = food.name;

    const quantity = document.createElement("p");
    quantity.textContent = "Meals: " + food.quantity;

    const time = document.createElement("p");
    time.textContent = "Available until: " + food.time;

    const location = document.createElement("p");
    location.textContent = "Location: " + food.location;

    const category = document.createElement("p");
    category.textContent = "Category: " + (food.category || "Not specified");

    const description = document.createElement("p");
    description.textContent = food.description;

    foodCard.appendChild(heading);
    foodCard.appendChild(quantity);
    foodCard.appendChild(time);
    foodCard.appendChild(location);
    foodCard.appendChild(category);
    foodCard.appendChild(description);

    // Optional donor-confirmed details
    if (food.preparedAt) {
        const prep = document.createElement("p");
        const formatted = new Date(food.preparedAt);
        prep.textContent =
            "Prepared: " + (isNaN(formatted.getTime()) ? food.preparedAt : formatted.toLocaleString());
        foodCard.appendChild(prep);
    }

    if (food.storageConditions) {
        const storage = document.createElement("p");
        storage.textContent = "Storage: " + food.storageConditions;
        foodCard.appendChild(storage);
    }

    if (food.additionalInfo) {
        const extra = document.createElement("p");
        extra.textContent = "Notes: " + food.additionalInfo;
        foodCard.appendChild(extra);
    }

    // Subtle AI metadata badge for listings assisted by the AI Food Scanner
    if (food.aiMetadata && Array.isArray(food.aiMetadata.recognizedItems) && food.aiMetadata.recognizedItems.length > 0) {
        const aiTag = document.createElement("p");
        aiTag.className = "food-card-ai-note";
        const itemNames = food.aiMetadata.recognizedItems.map(function(i) { return i.name; }).join(", ");
        aiTag.textContent = "AI-assisted scan: " + itemNames;
        foodCard.appendChild(aiTag);

        if (food.aiMetadata.requiresManualInspection && Array.isArray(food.aiMetadata.visualObservations) && food.aiMetadata.visualObservations.length > 0) {
            const flagNote = document.createElement("p");
            flagNote.className = "food-card-inspection-note";
            flagNote.textContent = "Manual inspection noted: " + food.aiMetadata.visualObservations.join("; ");
            foodCard.appendChild(flagNote);
        }
    }

    // Show the status on the Restaurant Dashboard
    if (container.id === "foodList") {

        const status = document.createElement("p");
        status.className = "food-card-status";
        status.textContent = "Status: " + food.status;

        foodCard.appendChild(status);

    }


    // Add Claim Food button on the NGO Dashboard
    if (
        container.id === "ngoFoodList" &&
        food.status === "available"
    ) {

        const claimButton = document.createElement("button");
        claimButton.textContent = "Claim Food";

        claimButton.addEventListener("click", function() {

            // Change the food status
            food.status = "claimed";

            // Save the updated information
            saveFoodListings();

            // Refresh the NGO food list
            renderNGOFood();

            showStatusMessage("Food claimed successfully!", false);

        });

        foodCard.appendChild(claimButton);

    }

    // Add Confirm Pickup button on Volunteer Dashboard
    if (
        container.id === "volunteerPickupList" &&
        food.status === "claimed"
    ) {

        const pickupButton = document.createElement("button");
        pickupButton.textContent = "Confirm Pickup";

        pickupButton.addEventListener("click", function() {

            food.status = "collected";

            saveFoodListings();

            renderVolunteerPickups();

            showStatusMessage("Food collection confirmed!", false);

        });

        foodCard.appendChild(pickupButton);

    }

    container.appendChild(foodCard);

}


// ==========================================
// 4. DISPLAY RESTAURANT FOOD LISTINGS
// ==========================================

function renderRestaurantFood() {

    if (!foodList) {
        return;
    }

    foodList.innerHTML = "";

    if (foodListings.length === 0) {

        foodList.innerHTML = "<p>You haven't posted any food yet.</p>";

        return;

    }

    foodListings.forEach(function(food) {

        displayFood(food, foodList);

    });

}


// ==========================================
// 5. DISPLAY AVAILABLE FOOD FOR NGOs
// ==========================================

function renderNGOFood() {

    if (!ngoFoodList) {
        return;
    }

    ngoFoodList.innerHTML = "";

    const availableFood = foodListings.filter(function(food) {

        return food.status === "available";

    });


    if (availableFood.length === 0) {

        ngoFoodList.innerHTML = "<p>No food is currently available.</p>";

        return;

    }


    availableFood.forEach(function(food) {

        displayFood(food, ngoFoodList);

    });

}

// DISPLAY CLAIMED FOOD FOR VOLUNTEERS

function renderVolunteerPickups() {

    if (!volunteerPickupList) {
        return;
    }

    volunteerPickupList.innerHTML = "";

    const claimedFood = foodListings.filter(function(food) {

        return food.status === "claimed";

    });

    if (claimedFood.length === 0) {

        volunteerPickupList.innerHTML =
            "<p>No pickups are currently available.</p>";

        return;

    }

    claimedFood.forEach(function(food) {

        displayFood(food, volunteerPickupList);

    });

}


// ==========================================
// 6. DISPLAY FOOD WHEN PAGE OPENS
// ==========================================

renderRestaurantFood();
renderNGOFood();
renderVolunteerPickups();


// ==========================================
// 7. HANDLE RESTAURANT FORM SUBMISSION
// ==========================================

if (foodForm) {

    foodForm.addEventListener("submit", function(event) {

        event.preventDefault();

        const preparedAtEl = document.getElementById("preparedAt");
        const storageEl = document.getElementById("storageConditions");
        const additionalInfoEl = document.getElementById("additionalInfo");

        const aiMetadata =
            window.foodRescueScanner && typeof window.foodRescueScanner.getPendingMetadata === "function"
                ? window.foodRescueScanner.getPendingMetadata()
                : null;

        const food = {

            id: Date.now() + Math.random(),

            name: document.getElementById("foodName").value.trim(),

            quantity: document.getElementById("quantity").value,

            time: document.getElementById("availableUntil").value,

            location: document.getElementById("location").value.trim(),

            category: document.getElementById("category").value,

            description: document.getElementById("description").value.trim(),

            preparedAt: preparedAtEl ? preparedAtEl.value : "",

            storageConditions: storageEl ? storageEl.value : "",

            additionalInfo: additionalInfoEl ? additionalInfoEl.value.trim() : "",

            status: "available"

        };

        if (aiMetadata) {
            food.aiMetadata = aiMetadata;
        }

        // Add the new food to the array
        foodListings.push(food);

        // Save the array
        const saved = saveFoodListings();

        if (!saved) {
            foodListings.pop();
            showStatusMessage("Could not save donation due to browser storage limits.", true);
            return;
        }

        // Update the restaurant dashboard
        renderRestaurantFood();

        // Clear the form & reset AI scanner state
        foodForm.reset();
        if (window.foodRescueScanner && typeof window.foodRescueScanner.clearAfterSubmit === "function") {
            window.foodRescueScanner.clearAfterSubmit();
        }

        showStatusMessage("Food posted successfully!", false);

    });

}

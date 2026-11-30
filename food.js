// food.js — أقسام الأكل (والأطباق بعد كده)

const categoryForm = document.getElementById("category-form");
const categoryNameInput = document.getElementById("category-name");
const categoryListEl = document.getElementById("category-list");

async function showCategories() {
  const all = await db.categories.toArray();

  categoryListEl.innerHTML = "";
  for (const c of all) {
    const li = document.createElement("li");

    const span = document.createElement("span");
    span.textContent = c.name;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete-btn";
    del.textContent = "مسح";
    del.addEventListener("click", async function () {
      const used = await db.dishes.where("categoryId").equals(c.id).count();
      if (used > 0) {
        alert("القسم ده فيه أطباق، امسح الأطباق أو انقلها الأول");
        return;
      }
      if (confirm("تمسح القسم ده؟\n" + c.name)) {
        await db.categories.delete(c.id);
        await showCategories();
      }
    });

    li.appendChild(span);
    li.appendChild(del);
    categoryListEl.appendChild(li);
  }
}

categoryForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const name = categoryNameInput.value.trim();
  if (!name) return;

  const all = await db.categories.toArray();
  const exists = all.some(function (c) { return c.name === name; });
  if (exists) {
    alert("القسم ده موجود بالفعل");
    return;
  }

  await db.categories.add({ name: name });
  categoryNameInput.value = "";
  await showCategories();
});

showCategories();
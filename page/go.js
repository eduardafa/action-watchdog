const form = document.getElementById('check')
form.addEventListener('submit', (event) => {
  event.preventDefault()
  location.href = `${form.getAttribute('action')}#${encodeURIComponent(document.getElementById('repo').value.trim())}`
})

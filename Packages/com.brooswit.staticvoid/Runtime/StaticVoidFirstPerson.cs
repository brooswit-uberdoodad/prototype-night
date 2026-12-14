using UnityEngine;

namespace StaticVoid
{
    public sealed class StaticVoidFirstPerson : MonoBehaviour
    {
        public float moveSpeed = 4f;
        public float lookSpeed = 2f;
        public float pitchLimit = 80f;
        public float gravity = 20f;
        private float pitch;
        private float verticalSpeed;
        private CharacterController controller;

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
            if (controller == null) controller = gameObject.AddComponent<CharacterController>();
            controller.height = 1.8f;
            controller.radius = .29f;
            controller.center = new Vector3(0, -.7f, 0);
            controller.stepOffset = .24f;
        }

        private void Update()
        {
            var input = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
            var move = (transform.forward * input.y + transform.right * input.x).normalized;
            if (controller.isGrounded) verticalSpeed = -1f;
            else verticalSpeed -= gravity * Time.deltaTime;
            controller.Move((move * moveSpeed + Vector3.up * verticalSpeed) * Time.deltaTime);
            transform.Rotate(0, Input.GetAxis("Mouse X") * lookSpeed, 0, Space.World);
            pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * lookSpeed, -pitchLimit, pitchLimit);
            var angles = transform.localEulerAngles;
            transform.localEulerAngles = new Vector3(pitch, angles.y, 0);
        }
    }
}
